type NavigatorPlatformInfo = Pick<Navigator, 'userAgent' | 'platform' | 'maxTouchPoints'>;

export function isIosDevice(
  navigatorInfo: NavigatorPlatformInfo = navigator
): boolean {
  return (
    /iPhone|iPad|iPod/i.test(navigatorInfo.userAgent) ||
    (navigatorInfo.platform === 'MacIntel' && navigatorInfo.maxTouchPoints > 1)
  );
}
