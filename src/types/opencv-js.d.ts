declare module '@techstark/opencv-js' {
  const cv:
    | import('@techstark/opencv-js/dist/src/types/opencv').CV
    | Promise<import('@techstark/opencv-js/dist/src/types/opencv').CV>;

  export default cv;
}
