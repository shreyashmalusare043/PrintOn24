import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowLeft, Check, Crop, ImagePlus, Printer, ScanLine, Upload, X } from 'lucide-react';
import { toast } from 'sonner';

const SHEET_WIDTH = 2480;
const SHEET_HEIGHT = 3508;
const CARD_WIDTH = 1011;
const CARD_HEIGHT = 638;
const CARD_X = (SHEET_WIDTH - CARD_WIDTH) / 2;
const FRONT_Y = 420;
const BACK_Y = 1280;
const CARD_ASPECT = CARD_WIDTH / CARD_HEIGHT;
const WARP_PREVIEW_WIDTH = 640;
const WARP_PREVIEW_HEIGHT = Math.round(WARP_PREVIEW_WIDTH / CARD_ASPECT);

type Side = 'front' | 'back';
type Point = { x: number; y: number };
type CardCorners = [Point, Point, Point, Point];
type CardImages = Record<Side, string>;
type CardCornerMap = Record<Side, CardCorners>;

const centeredCardCorners = (width: number, height: number): CardCorners => {
  const aspect = width / height;
  if (aspect >= CARD_ASPECT) {
    const cropWidth = CARD_ASPECT / aspect;
    const left = (1 - cropWidth) / 2;
    return [
      { x: left, y: 0 },
      { x: left + cropWidth, y: 0 },
      { x: left + cropWidth, y: 1 },
      { x: left, y: 1 }
    ];
  }
  const cropHeight = aspect / CARD_ASPECT;
  const top = (1 - cropHeight) / 2;
  return [
    { x: 0, y: top },
    { x: 1, y: top },
    { x: 1, y: top + cropHeight },
    { x: 0, y: top + cropHeight }
  ];
};

const solveLinearSystem = (matrix: number[][], values: number[]): number[] => {
  const size = values.length;
  const augmented = matrix.map((row, index) => [...row, values[index]]);

  for (let column = 0; column < size; column += 1) {
    let pivot = column;
    for (let row = column + 1; row < size; row += 1) {
      if (Math.abs(augmented[row][column]) > Math.abs(augmented[pivot][column])) {
        pivot = row;
      }
    }
    if (Math.abs(augmented[pivot][column]) < 1e-10) {
      throw new Error('The selected crop corners do not form a valid card shape.');
    }
    [augmented[column], augmented[pivot]] = [augmented[pivot], augmented[column]];
    const divisor = augmented[column][column];
    for (let cell = column; cell <= size; cell += 1) {
      augmented[column][cell] /= divisor;
    }
    for (let row = 0; row < size; row += 1) {
      if (row === column) continue;
      const factor = augmented[row][column];
      for (let cell = column; cell <= size; cell += 1) {
        augmented[row][cell] -= factor * augmented[column][cell];
      }
    }
  }

  return augmented.map(row => row[size]);
};

const warpImageToCanvas = (
  image: HTMLImageElement,
  corners: CardCorners,
  outputWidth: number,
  outputHeight: number
): HTMLCanvasElement => {
  const sourceMaxDimension = 2400;
  const sourceScale = Math.min(1, sourceMaxDimension / Math.max(image.naturalWidth, image.naturalHeight));
  const sourceWidth = Math.max(1, Math.round(image.naturalWidth * sourceScale));
  const sourceHeight = Math.max(1, Math.round(image.naturalHeight * sourceScale));
  const sourceCanvas = document.createElement('canvas');
  sourceCanvas.width = sourceWidth;
  sourceCanvas.height = sourceHeight;
  const sourceContext = sourceCanvas.getContext('2d', { willReadFrequently: true });
  if (!sourceContext) throw new Error('This browser could not prepare the card image.');
  sourceContext.drawImage(image, 0, 0, sourceWidth, sourceHeight);
  const sourcePixels = sourceContext.getImageData(0, 0, sourceWidth, sourceHeight);

  const destinationCorners = [
    { x: 0, y: 0 },
    { x: outputWidth, y: 0 },
    { x: outputWidth, y: outputHeight },
    { x: 0, y: outputHeight }
  ];
  const equations: number[][] = [];
  const values: number[] = [];
  corners.forEach((corner, index) => {
    const destination = destinationCorners[index];
    const sourceX = corner.x * sourceWidth;
    const sourceY = corner.y * sourceHeight;
    equations.push([
      destination.x, destination.y, 1, 0, 0, 0,
      -sourceX * destination.x, -sourceX * destination.y
    ]);
    values.push(sourceX);
    equations.push([
      0, 0, 0, destination.x, destination.y, 1,
      -sourceY * destination.x, -sourceY * destination.y
    ]);
    values.push(sourceY);
  });
  const [a, b, c, d, e, f, g, h] = solveLinearSystem(equations, values);

  const outputCanvas = document.createElement('canvas');
  outputCanvas.width = outputWidth;
  outputCanvas.height = outputHeight;
  const outputContext = outputCanvas.getContext('2d');
  if (!outputContext) throw new Error('This browser could not prepare the card preview.');
  const outputPixels = outputContext.createImageData(outputWidth, outputHeight);
  const sourceData = sourcePixels.data;
  const outputData = outputPixels.data;

  for (let y = 0; y < outputHeight; y += 1) {
    for (let x = 0; x < outputWidth; x += 1) {
      const denominator = g * x + h * y + 1;
      if (Math.abs(denominator) < 1e-10) continue;
      const sourceX = (a * x + b * y + c) / denominator;
      const sourceY = (d * x + e * y + f) / denominator;
      if (
        sourceX < 0 || sourceX >= sourceWidth - 1 ||
        sourceY < 0 || sourceY >= sourceHeight - 1
      ) continue;
      const x0 = Math.floor(sourceX);
      const y0 = Math.floor(sourceY);
      const x1 = x0 + 1;
      const y1 = y0 + 1;
      const xWeight = sourceX - x0;
      const yWeight = sourceY - y0;
      const topLeft = (y0 * sourceWidth + x0) * 4;
      const topRight = (y0 * sourceWidth + x1) * 4;
      const bottomLeft = (y1 * sourceWidth + x0) * 4;
      const bottomRight = (y1 * sourceWidth + x1) * 4;
      const outputIndex = (y * outputWidth + x) * 4;
      for (let channel = 0; channel < 3; channel += 1) {
        const top = sourceData[topLeft + channel] * (1 - xWeight) +
          sourceData[topRight + channel] * xWeight;
        const bottom = sourceData[bottomLeft + channel] * (1 - xWeight) +
          sourceData[bottomRight + channel] * xWeight;
        outputData[outputIndex + channel] = top * (1 - yWeight) + bottom * yWeight;
      }
      outputData[outputIndex + 3] = 255;
    }
  }
  outputContext.putImageData(outputPixels, 0, 0);
  return outputCanvas;
};

const autoDetectCardCorners = (image: HTMLImageElement): CardCorners => {
  const sampleSize = 360;
  const scale = Math.min(1, sampleSize / Math.max(image.naturalWidth, image.naturalHeight));
  const width = Math.max(1, Math.round(image.naturalWidth * scale));
  const height = Math.max(1, Math.round(image.naturalHeight * scale));
  const probe = document.createElement('canvas');
  probe.width = width;
  probe.height = height;
  const context = probe.getContext('2d', { willReadFrequently: true });
  if (!context) return centeredCardCorners(image.naturalWidth, image.naturalHeight);
  context.drawImage(image, 0, 0, width, height);
  const { data } = context.getImageData(0, 0, width, height);

  const sample = (x: number, y: number) => {
    const offset = (y * width + x) * 4;
    return [data[offset], data[offset + 1], data[offset + 2]];
  };
  const borderSamples = [
    sample(0, 0), sample(width - 1, 0), sample(width - 1, height - 1), sample(0, height - 1)
  ];
  const background = [0, 1, 2].map(channel =>
    borderSamples.reduce((sum, pixel) => sum + pixel[channel], 0) / borderSamples.length
  );
  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;
  const threshold = 42;
  for (let y = 0; y < height; y += 2) {
    for (let x = 0; x < width; x += 2) {
      const pixel = sample(x, y);
      const distance = Math.hypot(
        pixel[0] - background[0],
        pixel[1] - background[1],
        pixel[2] - background[2]
      );
      if (distance > threshold) {
        minX = Math.min(minX, x);
        minY = Math.min(minY, y);
        maxX = Math.max(maxX, x);
        maxY = Math.max(maxY, y);
      }
    }
  }

  if (maxX <= minX || maxY <= minY) {
    return centeredCardCorners(image.naturalWidth, image.naturalHeight);
  }
  const detectedAspect = (maxX - minX) / (maxY - minY);
  if (detectedAspect < 0.8 || detectedAspect > 2.8) {
    return centeredCardCorners(image.naturalWidth, image.naturalHeight);
  }
  const paddingX = Math.max(1, Math.round((maxX - minX) * 0.018));
  const paddingY = Math.max(1, Math.round((maxY - minY) * 0.018));
  const left = Math.max(0, minX - paddingX) / width;
  const top = Math.max(0, minY - paddingY) / height;
  const right = Math.min(width - 1, maxX + paddingX) / width;
  const bottom = Math.min(height - 1, maxY + paddingY) / height;
  return [
    { x: left, y: top },
    { x: right, y: top },
    { x: right, y: bottom },
    { x: left, y: bottom }
  ];
};

interface IdCardPrintEditorProps {
  initialImageUrl?: string;
  onClose: () => void;
  onSave: (pdf: Blob, isXerox: boolean) => Promise<void>;
}

export const IdCardPrintEditor: React.FC<IdCardPrintEditorProps> = ({
  initialImageUrl,
  onClose,
  onSave
}) => {
  const [images, setImages] = useState<CardImages>({ front: initialImageUrl || '', back: '' });
  const [corners, setCorners] = useState<CardCornerMap>({
    front: [
      { x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }, { x: 0, y: 1 }
    ],
    back: [
      { x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }, { x: 0, y: 1 }
    ]
  });
  const [imageSizes, setImageSizes] = useState<Record<Side, { width: number; height: number }>>({
    front: { width: 0, height: 0 },
    back: { width: 0, height: 0 }
  });
  const [activeSide, setActiveSide] = useState<Side>('front');
  const [isXerox, setIsXerox] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [warpedCards, setWarpedCards] = useState<Partial<Record<Side, string>>>({});
  const [imageRevision, setImageRevision] = useState(0);
  const inputRefs = useRef<Record<Side, HTMLInputElement | null>>({ front: null, back: null });
  const loadedImages = useRef<Partial<Record<Side, HTMLImageElement>>>({});
  const activeObjectUrls = useRef<Partial<Record<Side, string>>>({});
  const stageSvgRef = useRef<SVGSVGElement>(null);
  const sheetCanvasRef = useRef<HTMLCanvasElement>(null);
  const draggingCorner = useRef<number | null>(null);

  useEffect(() => {
    setImages(current => ({ ...current, front: initialImageUrl || '' }));
  }, [initialImageUrl]);

  useEffect(() => () => {
    Object.values(activeObjectUrls.current).forEach(url => {
      if (url) URL.revokeObjectURL(url);
    });
  }, []);

  useEffect(() => {
    (['front', 'back'] as const).forEach(side => {
      const src = images[side];
      if (!src) {
        loadedImages.current[side] = undefined;
        setImageSizes(current => ({ ...current, [side]: { width: 0, height: 0 } }));
        return;
      }
      const image = new Image();
      if (src.startsWith('http')) image.crossOrigin = 'anonymous';
      image.onload = () => {
        loadedImages.current[side] = image;
        setImageSizes(current => ({
          ...current,
          [side]: { width: image.naturalWidth, height: image.naturalHeight }
        }));
        setCorners(current => ({
          ...current,
          [side]: autoDetectCardCorners(image)
        }));
        setImageRevision(revision => revision + 1);
      };
      image.onerror = () => toast.error(`Could not load the ${side} image. Please try another image.`);
      image.src = src;
    });
  }, [images.front, images.back]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      const next: Partial<Record<Side, string>> = {};
      (['front', 'back'] as const).forEach(side => {
        const image = loadedImages.current[side];
        if (!image) return;
        try {
          next[side] = warpImageToCanvas(image, corners[side], WARP_PREVIEW_WIDTH, WARP_PREVIEW_HEIGHT)
            .toDataURL('image/jpeg', 0.9);
        } catch (error) {
          console.error('Unable to render ID card crop preview:', error);
          toast.error(error instanceof Error ? error.message : 'Could not render the card crop.');
        }
      });
      setWarpedCards(next);
    }, 180);
    return () => window.clearTimeout(timer);
  }, [corners, imageRevision]);

  useEffect(() => {
    const canvas = sheetCanvasRef.current;
    const context = canvas?.getContext('2d');
    if (!canvas || !context) return;
    canvas.width = SHEET_WIDTH;
    canvas.height = SHEET_HEIGHT;
    context.fillStyle = '#ffffff';
    context.fillRect(0, 0, SHEET_WIDTH, SHEET_HEIGHT);

    const drawCard = (side: Side, y: number) => {
      const dataUrl = warpedCards[side];
      if (!dataUrl) return;
      const card = new Image();
      card.onload = () => {
        const sheetContext = canvas.getContext('2d');
        if (!sheetContext) return;
        sheetContext.save();
        sheetContext.filter = isXerox ? 'grayscale(1) contrast(1.35) brightness(1.08)' : 'none';
        sheetContext.drawImage(card, CARD_X, y, CARD_WIDTH, CARD_HEIGHT);
        sheetContext.restore();
      };
      card.src = dataUrl;
    };
    drawCard('front', FRONT_Y);
    drawCard('back', BACK_Y);
  }, [warpedCards, isXerox]);

  const acceptImage = useCallback((side: Side, file?: File) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      toast.error('Choose a JPG, PNG, or other image file for the card side.');
      return;
    }
    const previousUrl = activeObjectUrls.current[side];
    if (previousUrl) URL.revokeObjectURL(previousUrl);
    const objectUrl = URL.createObjectURL(file);
    activeObjectUrls.current[side] = objectUrl;
    setImages(current => ({ ...current, [side]: objectUrl }));
    setActiveSide(side);
  }, []);

  const handlePointerMove = (event: React.PointerEvent<SVGSVGElement>) => {
    const cornerIndex = draggingCorner.current;
    if (cornerIndex === null) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const point = {
      x: Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width)),
      y: Math.max(0, Math.min(1, (event.clientY - rect.top) / rect.height))
    };
    setCorners(current => ({
      ...current,
      [activeSide]: current[activeSide].map((corner, index) =>
        index === cornerIndex ? point : corner
      ) as CardCorners
    }));
  };

  const renderA4Canvas = async (): Promise<HTMLCanvasElement> => {
    if (!images.front || !images.back) {
      throw new Error('Upload both the front and back sides before saving the ID card PDF.');
    }
    const canvas = document.createElement('canvas');
    canvas.width = SHEET_WIDTH;
    canvas.height = SHEET_HEIGHT;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('This browser could not create the A4 print sheet.');
    context.fillStyle = '#ffffff';
    context.fillRect(0, 0, SHEET_WIDTH, SHEET_HEIGHT);
    for (const [side, y] of [['front', FRONT_Y], ['back', BACK_Y]] as const) {
      const image = loadedImages.current[side];
      if (!image) throw new Error(`The ${side} image is still loading. Please try again.`);
      const card = warpImageToCanvas(image, corners[side], CARD_WIDTH, CARD_HEIGHT);
      context.save();
      context.filter = isXerox ? 'grayscale(1) contrast(1.35) brightness(1.08)' : 'none';
      context.drawImage(card, CARD_X, y, CARD_WIDTH, CARD_HEIGHT);
      context.restore();
    }
    return canvas;
  };

  const handleSave = async () => {
    if (isSaving) return;
    setIsSaving(true);
    try {
      const canvas = await renderA4Canvas();
      const { jsPDF } = await import('jspdf');
      const pdf = new jsPDF({
        orientation: 'portrait',
        unit: 'mm',
        format: 'a4',
        compress: true
      });
      pdf.addImage(canvas.toDataURL('image/jpeg', 0.98), 'JPEG', 0, 0, 210, 297, undefined, 'FAST');
      await onSave(pdf.output('blob'), isXerox);
      toast.success('A4 ID card print sheet added to your print queue.');
      onClose();
    } catch (error) {
      console.error('Failed to export the ID card print PDF:', error);
      toast.error(error instanceof Error ? error.message : 'Could not create the A4 PDF.');
    } finally {
      setIsSaving(false);
    }
  };

  const activeImageSize = imageSizes[activeSide];
  const activeImage = images[activeSide];
  const activeCorners = corners[activeSide];
  const activeSrc = images[activeSide];
  const pointList = activeCorners.map(point => `${point.x * 1000},${point.y * 1000}`).join(' ');

  return (
    <div className="fixed inset-0 z-[60] flex h-[100dvh] w-screen flex-col overflow-hidden bg-[#090b10] text-white">
      <header className="flex shrink-0 items-center justify-between gap-3 border-b border-white/10 bg-[#10131b] px-4 py-3 sm:px-6">
        <div className="flex min-w-0 items-center gap-3">
          <button
            type="button"
            onClick={onClose}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-white/5 text-white/80 transition hover:bg-white/10"
            aria-label="Back to image editor"
          >
            <ArrowLeft className="h-5 w-5" />
          </button>
          <div className="min-w-0">
            <h1 className="truncate text-sm font-bold sm:text-base">ID Card Print · A4</h1>
            <p className="hidden text-xs text-slate-400 sm:block">ISO ID-1 · 85.6 × 54 mm · 300 DPI</p>
          </div>
        </div>
        <button
          type="button"
          onClick={handleSave}
          disabled={isSaving || !images.front || !images.back}
          className="flex shrink-0 items-center gap-2 rounded-xl bg-[#ff2417] px-3 py-2.5 text-xs font-bold text-white shadow-lg shadow-red-950/30 transition hover:bg-red-500 disabled:cursor-not-allowed disabled:opacity-45 sm:px-5 sm:text-sm"
        >
          <Check className="h-4 w-4" />
          <span>{isSaving ? 'Creating PDF…' : 'Done / Save to Print'}</span>
        </button>
      </header>

      <main className="flex min-h-0 flex-1 flex-col overflow-hidden lg:flex-row">
        <section className="flex min-h-0 flex-1 flex-col items-center justify-center gap-3 overflow-hidden px-3 py-4 sm:px-6">
          <div className="flex w-full max-w-5xl items-center justify-between gap-3">
            <div className="flex items-center gap-2 rounded-xl border border-white/10 bg-white/[0.04] p-1">
              {(['front', 'back'] as const).map(side => (
                <button
                  type="button"
                  key={side}
                  onClick={() => setActiveSide(side)}
                  className={`rounded-lg px-3 py-2 text-xs font-semibold capitalize transition ${
                    activeSide === side ? 'bg-white text-slate-950' : 'text-slate-300 hover:bg-white/10'
                  }`}
                >
                  {side} Side
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => {
                const image = loadedImages.current[activeSide];
                if (!image) return;
                setCorners(current => ({ ...current, [activeSide]: autoDetectCardCorners(image) }));
                toast.success('Card edges detected. Drag the corners to fine-tune.');
              }}
              disabled={!activeImage}
              className="flex items-center gap-2 rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2 text-xs font-semibold text-slate-200 transition hover:bg-white/10 disabled:opacity-40"
            >
              <ScanLine className="h-4 w-4 text-red-400" />
              Auto-crop
            </button>
          </div>

          <div className="flex min-h-0 w-full flex-1 items-center justify-center overflow-hidden rounded-2xl border border-white/10 bg-[#11141c] p-3 sm:p-5">
            {activeSrc && activeImageSize.width > 0 ? (
              <div
                className="relative max-h-full max-w-full overflow-hidden rounded-lg shadow-2xl"
                style={{
                  aspectRatio: `${activeImageSize.width} / ${activeImageSize.height}`,
                  width: `min(100%, 900px, calc((100dvh - 260px) * ${activeImageSize.width / activeImageSize.height}))`,
                  maxHeight: '100%'
                }}
              >
                <img
                  src={activeSrc}
                  alt={`${activeSide} side source`}
                  className="absolute inset-0 h-full w-full select-none object-fill"
                  draggable={false}
                />
                <svg
                  ref={stageSvgRef}
                  viewBox="0 0 1000 1000"
                  preserveAspectRatio="none"
                  className="absolute inset-0 h-full w-full touch-none"
                  onPointerMove={handlePointerMove}
                  onPointerUp={() => { draggingCorner.current = null; }}
                  onPointerCancel={() => { draggingCorner.current = null; }}
                >
                  <polygon points={pointList} fill="rgba(255,36,23,0.12)" stroke="#ff392d" strokeWidth="5" vectorEffect="non-scaling-stroke" />
                  {activeCorners.map((point, index) => (
                    <circle
                      key={`${activeSide}-${index}`}
                      cx={point.x * 1000}
                      cy={point.y * 1000}
                      r="16"
                      fill="#ff2417"
                      stroke="white"
                      strokeWidth="5"
                      vectorEffect="non-scaling-stroke"
                      className="cursor-crosshair"
                      onPointerDown={event => {
                        event.preventDefault();
                        event.currentTarget.ownerSVGElement?.setPointerCapture(event.pointerId);
                        draggingCorner.current = index;
                      }}
                    />
                  ))}
                </svg>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => inputRefs.current[activeSide]?.click()}
                className="flex max-w-sm flex-col items-center gap-3 rounded-2xl border border-dashed border-white/20 px-8 py-12 text-center text-slate-300 transition hover:border-red-400/70 hover:bg-white/[0.03]"
              >
                <ImagePlus className="h-8 w-8 text-red-400" />
                <span className="font-semibold">Upload {activeSide} side</span>
                <span className="text-xs text-slate-500">JPG, PNG, WebP or another image format</span>
              </button>
            )}
          </div>
          <p className="text-center text-[11px] text-slate-500">
            Drag the four red handles to align the card edges and correct perspective.
          </p>
        </section>

        <aside className="flex max-h-[34dvh] shrink-0 flex-col gap-3 overflow-y-auto border-t border-white/10 bg-[#10131b] p-3 sm:p-4 lg:max-h-none lg:w-[360px] lg:border-l lg:border-t-0 lg:p-5">
          <div className="flex min-h-0 flex-1 flex-col items-center gap-2">
            <div className="flex w-full items-center justify-between">
              <div>
                <h2 className="text-sm font-bold">A4 print preview</h2>
                <p className="text-[11px] text-slate-500">2480 × 3508 px · Portrait</p>
              </div>
              <Printer className="h-4 w-4 text-slate-400" />
            </div>
            <div className="flex min-h-0 w-full flex-1 items-center justify-center overflow-hidden rounded-xl bg-[#080a0f] p-2">
              <canvas
                ref={sheetCanvasRef}
                className="h-full max-h-[25dvh] w-auto max-w-full border border-slate-700 bg-white shadow-xl lg:max-h-full"
                aria-label="A4 print sheet preview"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            {(['front', 'back'] as const).map(side => (
              <div key={side} className="flex min-w-0 items-center gap-2 rounded-xl border border-white/10 bg-white/[0.04] p-2">
                <button
                  type="button"
                  onClick={() => inputRefs.current[side]?.click()}
                  className="flex min-w-0 flex-1 items-center gap-2 text-left"
                >
                  <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${images[side] ? 'bg-emerald-500/15 text-emerald-400' : 'bg-white/5 text-slate-400'}`}>
                    {images[side] ? <Check className="h-4 w-4" /> : <Upload className="h-4 w-4" />}
                  </span>
                  <span className="min-w-0">
                    <span className="block text-[11px] font-semibold capitalize">{side} Side</span>
                    <span className="block truncate text-[10px] text-slate-500">{images[side] ? 'Image ready' : 'Upload image'}</span>
                  </span>
                </button>
                <input
                  ref={element => { inputRefs.current[side] = element; }}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={event => {
                    acceptImage(side, event.target.files?.[0]);
                    event.target.value = '';
                  }}
                />
              </div>
            ))}
          </div>

          <div className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-white/[0.04] p-3">
            <div>
              <p className="text-xs font-semibold">Xerox Clean Mode</p>
              <p className="text-[10px] text-slate-500">Grayscale · high contrast · brighter</p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={isXerox}
              onClick={() => setIsXerox(value => !value)}
              className={`relative h-6 w-11 rounded-full transition ${isXerox ? 'bg-red-500' : 'bg-slate-700'}`}
            >
              <span className={`absolute top-1 h-4 w-4 rounded-full bg-white transition ${isXerox ? 'left-6' : 'left-1'}`} />
              <span className="sr-only">{isXerox ? 'Xerox Clean Mode on' : 'Original Color'}</span>
            </button>
          </div>
          <p className="text-[10px] leading-relaxed text-slate-500">
            {isXerox ? 'Xerox Clean Mode (B&W)' : 'Original Color'} · Card size 1011 × 638 px. Front at y=420 px; back at y=1280 px.
          </p>
          <button
            type="button"
            onClick={onClose}
            className="hidden items-center justify-center gap-2 rounded-xl border border-white/10 py-2.5 text-xs font-semibold text-slate-300 transition hover:bg-white/5 lg:flex"
          >
            <X className="h-4 w-4" />
            Back to Image Edit
          </button>
        </aside>
      </main>

      <footer className="flex shrink-0 items-center justify-between gap-3 border-t border-white/10 bg-[#10131b] px-4 py-2.5 text-[11px] text-slate-400 sm:px-6">
        <span className="flex items-center gap-2"><Crop className="h-3.5 w-3.5" /> Manual perspective crop available</span>
        <button type="button" onClick={onClose} className="flex items-center gap-1.5 font-semibold text-slate-300 lg:hidden">
          <ArrowLeft className="h-3.5 w-3.5" /> Exit ID mode
        </button>
      </footer>
    </div>
  );
};
