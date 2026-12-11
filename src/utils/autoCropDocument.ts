import type { CV } from '@techstark/opencv-js/dist/src/types/opencv';

type Point = { x: number; y: number };
type OpenCvRuntime = CV & { onRuntimeInitialized?: () => void };
const MIN_DOCUMENT_AREA_RATIO = 0.015;

let openCvPromise: Promise<OpenCvRuntime> | undefined;

export const orderDocumentCorners = (points: Point[]): [Point, Point, Point, Point] | null => {
  if (points.length !== 4) return null;

  const topLeft = points.reduce((best, point) =>
    point.x + point.y < best.x + best.y ? point : best
  );
  const bottomRight = points.reduce((best, point) =>
    point.x + point.y > best.x + best.y ? point : best
  );
  const topRight = points.reduce((best, point) =>
    point.y - point.x < best.y - best.x ? point : best
  );
  const bottomLeft = points.reduce((best, point) =>
    point.y - point.x > best.y - best.x ? point : best
  );

  const ordered = [topLeft, topRight, bottomRight, bottomLeft] as const;
  const uniquePoints = new Set(ordered.map(point => `${point.x},${point.y}`));
  return uniquePoints.size === 4 ? [...ordered] : null;
};

const loadOpenCv = async (): Promise<OpenCvRuntime> => {
  if (!openCvPromise) {
    openCvPromise = (async () => {
      const { default: cvModule } = await import('@techstark/opencv-js');
      const cv = await cvModule;

      if (!cv.Mat) {
        await new Promise<void>((resolve, reject) => {
          const timeout = window.setTimeout(
            () => reject(new Error('OpenCV initialization timed out.')),
            20000
          );
          cv.onRuntimeInitialized = () => {
            window.clearTimeout(timeout);
            resolve();
          };
        });
      }

      return cv;
    })();

    openCvPromise.catch(() => {
      openCvPromise = undefined;
    });
  }

  return openCvPromise;
};

const loadImage = (url: string): Promise<HTMLImageElement> =>
  new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('Could not load the image for automatic cropping.'));
    image.src = url;
  });

const distance = (first: Point, second: Point): number =>
  Math.hypot(first.x - second.x, first.y - second.y);

export const autoCropDocument = async (
  imageUrl: string
): Promise<{ url: string; width: number; height: number } | null> => {
  const image = await loadImage(imageUrl);
  const maxDetectionDimension = 1200;
  const detectionScale = Math.min(
    1,
    maxDetectionDimension / Math.max(image.naturalWidth, image.naturalHeight)
  );
  const detectionCanvas = document.createElement('canvas');
  detectionCanvas.width = Math.max(1, Math.round(image.naturalWidth * detectionScale));
  detectionCanvas.height = Math.max(1, Math.round(image.naturalHeight * detectionScale));
  const detectionContext = detectionCanvas.getContext('2d');

  if (!detectionContext) {
    throw new Error('Could not prepare the image for automatic cropping.');
  }

  detectionContext.drawImage(image, 0, 0, detectionCanvas.width, detectionCanvas.height);

  const cv = await loadOpenCv();
  const source = cv.imread(image);
  const detection = cv.imread(detectionCanvas);
  const gray = new cv.Mat();
  const blurred = new cv.Mat();
  const edges = new cv.Mat();
  const contours = new cv.MatVector();
  const hierarchy = new cv.Mat();
  let warped: InstanceType<typeof cv.Mat> | undefined;
  let transform: InstanceType<typeof cv.Mat> | undefined;
  let sourceCorners: InstanceType<typeof cv.Mat> | undefined;
  let destinationCorners: InstanceType<typeof cv.Mat> | undefined;

  try {
    cv.cvtColor(detection, gray, cv.COLOR_RGBA2GRAY);
    cv.GaussianBlur(gray, blurred, new cv.Size(5, 5), 0);
    cv.Canny(blurred, edges, 50, 150);
    cv.findContours(edges, contours, hierarchy, cv.RETR_LIST, cv.CHAIN_APPROX_SIMPLE);

    const imageArea = detectionCanvas.width * detectionCanvas.height;
    let bestCorners: [Point, Point, Point, Point] | null = null;
    let bestArea = 0;

    for (let index = 0; index < contours.size(); index += 1) {
      const contour = contours.get(index);
      const approximation = new cv.Mat();

      try {
        const perimeter = cv.arcLength(contour, true);
        cv.approxPolyDP(contour, approximation, perimeter * 0.02, true);
        if (approximation.rows !== 4 || !cv.isContourConvex(approximation)) continue;

        const area = cv.contourArea(approximation);
        const areaRatio = area / imageArea;
        if (areaRatio < MIN_DOCUMENT_AREA_RATIO || areaRatio > 0.98 || area <= bestArea) continue;

        const coordinates = approximation.data32S;
        const points: Point[] = [];
        for (let pointIndex = 0; pointIndex < coordinates.length; pointIndex += 2) {
          points.push({ x: coordinates[pointIndex], y: coordinates[pointIndex + 1] });
        }

        const ordered = orderDocumentCorners(points);
        if (!ordered) continue;

        const edgeMargin = Math.min(
          ...ordered.map(point =>
            Math.min(
              point.x,
              point.y,
              detectionCanvas.width - point.x,
              detectionCanvas.height - point.y
            )
          )
        );
        if (edgeMargin < Math.min(detectionCanvas.width, detectionCanvas.height) * 0.005) {
          continue;
        }

        bestCorners = ordered;
        bestArea = area;
      } finally {
        contour.delete();
        approximation.delete();
      }
    }

    if (!bestCorners) return null;

    const scaleX = image.naturalWidth / detectionCanvas.width;
    const scaleY = image.naturalHeight / detectionCanvas.height;
    const originalCorners = bestCorners.map(point => ({
      x: point.x * scaleX,
      y: point.y * scaleY
    })) as [Point, Point, Point, Point];
    const [topLeft, topRight, bottomRight, bottomLeft] = originalCorners;
    const outputWidth = Math.round(
      Math.max(distance(topLeft, topRight), distance(bottomLeft, bottomRight))
    );
    const outputHeight = Math.round(
      Math.max(distance(topLeft, bottomLeft), distance(topRight, bottomRight))
    );

    if (outputWidth < 2 || outputHeight < 2) return null;

    sourceCorners = cv.matFromArray(4, 1, cv.CV_32FC2, [
      topLeft.x, topLeft.y,
      topRight.x, topRight.y,
      bottomRight.x, bottomRight.y,
      bottomLeft.x, bottomLeft.y
    ]);
    destinationCorners = cv.matFromArray(4, 1, cv.CV_32FC2, [
      0, 0,
      outputWidth - 1, 0,
      outputWidth - 1, outputHeight - 1,
      0, outputHeight - 1
    ]);
    transform = cv.getPerspectiveTransform(sourceCorners, destinationCorners);
    warped = new cv.Mat();
    cv.warpPerspective(
      source,
      warped,
      transform,
      new cv.Size(outputWidth, outputHeight),
      cv.INTER_LINEAR,
      cv.BORDER_CONSTANT,
      new cv.Scalar(255, 255, 255, 255)
    );

    const outputCanvas = document.createElement('canvas');
    cv.imshow(outputCanvas, warped);
    return {
      url: outputCanvas.toDataURL('image/png'),
      width: outputWidth,
      height: outputHeight
    };
  } finally {
    source.delete();
    detection.delete();
    gray.delete();
    blurred.delete();
    edges.delete();
    contours.delete();
    hierarchy.delete();
    warped?.delete();
    transform?.delete();
    sourceCorners?.delete();
    destinationCorners?.delete();
  }
};
