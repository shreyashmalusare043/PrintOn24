const APM_UPLOAD_EXTENSIONS = new Set(['pdf', 'jpg', 'jpeg', 'png']);

export function isApmSupportedFileName(fileName: string): boolean {
  const extension = fileName.split('.').pop()?.toLowerCase();
  return extension !== undefined && APM_UPLOAD_EXTENSIONS.has(extension);
}
