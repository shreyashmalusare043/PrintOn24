import { Capacitor } from '@capacitor/core';
import { ArrowLeft, CircleCheck, CircleX } from 'lucide-react';
import React, { useCallback, useContext, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { PrintPerfectContext, PrintPerfectProvider, usePrintPerfect } from '../../contexts/PrintPerfectContext';
import { APP_DOWNLOAD_SUGGESTION_KEY } from '../../lib/appLinks';
import { type AndroidPermissionName, AppPermissions } from '../../native/appPermissions';
import { type SharedFile, SharedFiles, type SharedFilesResult } from '../../native/sharedFiles';
import { verifyPayUPaymentViaEdge } from '../../services/api';
import type { PrintOrder } from '../../types/printperfect';
import { isIosDevice } from '../../utils/devicePlatform';
import { isOrderReceiptAvailable } from '../../utils/orderPayment';
import { AuthModal } from '../auth/AuthModal';
import { CheckoutView } from '../checkout/CheckoutView';
import { AppDownloadSuggestionModal } from '../common/AppDownloadSuggestionModal';
import { BottomNav, type TabType } from '../common/BottomNav';
import { CookieConsentBanner } from '../common/CookieConsentBanner';
import { NavigationDrawer } from '../common/NavigationDrawer';
import { NotificationsModal } from '../common/NotificationsModal';
import { StartBusinessModal } from '../common/StartBusinessModal';
import { TopHeader } from '../common/TopHeader';
import { DrawerContentModal } from '../drawer/DrawerContentModal';
import { AllEnterprisesModal } from '../enterprise/AllEnterprisesModal';
import { AndroidShareShopDialog } from '../enterprise/AndroidShareShopDialog';
import { SpecificEnterpriseView } from '../enterprise/SpecificEnterpriseView';
import { DesktopHomeView } from '../home/DesktopHomeView';
// Core Application Views
import { HomeView } from '../home/HomeView';
import { ShortViewReceiptModal } from '../home/ShortViewReceiptModal';
import { AboutUsView } from '../pages/AboutUsView';
import { CancelledOrdersView } from '../pages/CancelledOrdersView';
import { CareersView } from '../pages/CareersView';
import { ContactUsView } from '../pages/ContactUsView';
import { FeedbackView } from '../pages/FeedbackView';
import { HowToUseView } from '../pages/HowToUseView';
import { PrivacyPolicyView } from '../pages/PrivacyPolicyView';
import { RequestAdsView } from '../pages/RequestAdsView';
import { SettingsPreferencesView } from '../pages/SettingsPreferencesView';
// Dedicated Left Menu Full Page Views
import { StartBusinessView } from '../pages/StartBusinessView';
import { TermsConditionsView } from '../pages/TermsConditionsView';
import { ProfileView } from '../profile/ProfileView';
import { MyReceiptsView } from '../receipt/MyReceiptsView';
import { ThermalReceiptView } from '../receipt/ThermalReceiptView';
import { ReportAnalyticsView } from '../report/ReportAnalyticsView';
import { ScanView } from '../scan/ScanView';
import { UploadConfigurationView } from '../upload/UploadConfigurationView';
import { DesktopHeader } from './DesktopHeader';
// Desktop Shell Components
import { DesktopSidebar } from './DesktopSidebar';

const handledShopUrls = new Set<string>();
const POST_AUTH_VIEW_KEY = 'printon24_post_auth_view';

interface PaymentFailureDetails {
  txnid: string;
  orderId: string;
  reason: string;
}

type ActiveView =
  | 'home'
  | 'specific_enterprise'
  | 'upload'
  | 'scan'
  | 'checkout'
  | 'payment_return'
  | 'thermal_receipt'
  | 'report'
  | 'profile'
  | 'my_receipts'
  | 'cancelled_orders'
  | 'start_business'
  | 'about_us'
  | 'privacy_policy'
  | 'terms_conditions'
  | 'settings'
  | 'careers'
  | 'feedback'
  | 'request_ads'
  | 'contact_us'
  | 'how_to_use';

const PrintPerfectAppContent: React.FC = () => {
  const {
    activeReceiptOrder,
    setActiveReceiptOrder,
    confirmOrderPayment,
    selectEnterprise,
    restoreOrderForCheckout,
    selectedEnterprise,
    verifyAndSelectShopByCode,
    unreadNotifCount,
    orders,
    isAuthModalOpen,
    closeAuthModal,
    authModalTitle,
    authModalSubtitle
  } = usePrintPerfect();

  const startsOnUploadRoute = /^\/upload\/?$/i.test(window.location.pathname);
  const startsOnScanRoute = window.location.pathname === '/scan';
  const startsOnPrivateReportRoute = window.location.pathname.startsWith('/app/report');
  const startsOnPrivatePrivacyRoute = /^\/app\/privacy\/?$/i.test(window.location.pathname);
  const startsOnPrivateTermsRoute = /^\/app\/(?:terms|terms-and-conditions)\/?$/i.test(window.location.pathname);
  const startsOnPrivateSettingsRoute = /^\/app\/settings\/?$/i.test(window.location.pathname);
  const shouldReturnToCancelledOrders = sessionStorage.getItem(POST_AUTH_VIEW_KEY) === 'cancelled_orders';
  const paymentStatusOnLoad = new URLSearchParams(window.location.search).get('payment_status');
  const isPayUReturn = paymentStatusOnLoad === 'success' || paymentStatusOnLoad === 'failed';
  const initialView: ActiveView = shouldReturnToCancelledOrders ? 'cancelled_orders' : isPayUReturn ? 'payment_return' : startsOnUploadRoute ? 'upload' : startsOnScanRoute ? 'scan' : startsOnPrivateReportRoute ? 'report' : startsOnPrivatePrivacyRoute ? 'privacy_policy' : startsOnPrivateTermsRoute ? 'terms_conditions' : startsOnPrivateSettingsRoute ? 'settings' : 'home';
  const [activeTab, setActiveTab] = useState<TabType>(startsOnUploadRoute ? 'upload' : startsOnPrivateReportRoute ? 'report' : 'home');
  const [currentView, setCurrentView] = useState<ActiveView>(initialView);
  const [autoDownloadReceiptOrderId, setAutoDownloadReceiptOrderId] = useState<string | null>(null);
  const [preserveUploadSessionOnMount, setPreserveUploadSessionOnMount] = useState(false);
  const [paymentFailure, setPaymentFailure] = useState<PaymentFailureDetails | null>(null);
  const [isAppDownloadSuggestionOpen, setIsAppDownloadSuggestionOpen] = useState(false);
  const canOfferAppDownload = !Capacitor.isNativePlatform() && !isIosDevice();

  // Modals state
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [isNotificationsOpen, setIsNotificationsOpen] = useState(false);
  const [isStartBusinessOpen, setIsStartBusinessOpen] = useState(false);
  const [isAllEnterprisesOpen, setIsAllEnterprisesOpen] = useState(false);
  const [isAndroidShareShopOpen, setIsAndroidShareShopOpen] = useState(false);
  const [androidSharedFiles, setAndroidSharedFiles] = useState<File[] | null>(null);
  const [selectedDrawerSection, setSelectedDrawerSection] = useState<string | null>(null);
  const [shortReceiptOrder, setShortReceiptOrder] = useState<PrintOrder | null>(null);
  const handledSharePayloads = React.useRef(new Set<string>());
  const handledPayUReturn = React.useRef<string | null>(null);

  useEffect(() => {
    if (shouldReturnToCancelledOrders) {
      sessionStorage.removeItem(POST_AUTH_VIEW_KEY);
    }
  }, [shouldReturnToCancelledOrders]);

  const openAppDownloadSuggestion = useCallback(() => {
    if (canOfferAppDownload && localStorage.getItem(APP_DOWNLOAD_SUGGESTION_KEY) !== 'true') {
      setIsAppDownloadSuggestionOpen(true);
    }
  }, [canOfferAppDownload]);

  const scheduleAppDownloadSuggestion = useCallback(() => {
    window.setTimeout(openAppDownloadSuggestion, 6000);
  }, [openAppDownloadSuggestion]);

  useEffect(() => {
    if (!canOfferAppDownload || localStorage.getItem(APP_DOWNLOAD_SUGGESTION_KEY) === 'true') return;

    const params = new URLSearchParams(window.location.search);
    const isShopLanding =
      /^\/(?:shopkeeper|shop|terminal|counter)\/[^/]+\/?$/i.test(window.location.pathname) ||
      ['shop', 'shopId', 'terminal', 'qr'].some(param => params.has(param)) ||
      params.get('payment_status') === 'success';
    if (isShopLanding) return;

    const timeout = window.setTimeout(openAppDownloadSuggestion, 800);
    return () => window.clearTimeout(timeout);
  }, [canOfferAppDownload, openAppDownloadSuggestion]);

  useEffect(() => {
    if (!Capacitor.isNativePlatform() || Capacitor.getPlatform() !== 'android') return;

    const requestFreshInstallPermissions = async () => {
      try {
        const statuses = await AppPermissions.getPermissionStatuses();
        const permissions: AndroidPermissionName[] = ['camera', 'location', 'notifications'];
        for (const permission of permissions) {
          if (statuses[permission] === 'prompt') {
            await AppPermissions.requestPermission({ permission });
          }
        }
      } catch (error) {
        console.error('Could not request Android app permissions:', error);
        toast.error('Could not request app permissions. You can manage them in Android Settings.');
      }
    };

    void requestFreshInstallPermissions();
  }, []);

  useEffect(() => {
    if (!Capacitor.isNativePlatform() || Capacitor.getPlatform() !== 'android') return;

    let isMounted = true;
    let listener: { remove: () => Promise<void> } | undefined;

    const receiveSharedFiles = async (payload: SharedFilesResult) => {
      const payloadKey = payload.files.map(file => file.uri).join('|');
      if (payloadKey && handledSharePayloads.current.has(payloadKey)) return;
      if (payloadKey) handledSharePayloads.current.add(payloadKey);

      const cachedUris = payload.files.map(file => file.uri);
      try {
        const files = await Promise.all(payload.files.map(async (sharedFile: SharedFile) => {
          const extension = sharedFile.name.split('.').pop()?.toLowerCase();
          if (!extension || !['pdf', 'doc', 'docx', 'jpg', 'jpeg', 'png', 'webp'].includes(extension)) {
            throw new Error(`"${sharedFile.name}" is not a supported file. Share a PDF, DOC, DOCX, JPG, PNG, or WEBP.`);
          }
          if (sharedFile.size > 50 * 1024 * 1024) {
            throw new Error(`"${sharedFile.name}" is larger than the 50 MB upload limit.`);
          }

          const response = await fetch(Capacitor.convertFileSrc(sharedFile.uri));
          if (!response.ok) {
            throw new Error(`Could not open the shared file "${sharedFile.name}".`);
          }
          const blob = await response.blob();
          if (blob.size > 50 * 1024 * 1024) {
            throw new Error(`"${sharedFile.name}" is larger than the 50 MB upload limit.`);
          }
          return new File([blob], sharedFile.name, {
            type: sharedFile.mimeType || blob.type || 'application/octet-stream'
          });
        }));

        if (!isMounted) return;
        if (payload.errors.length > 0) {
          toast.error(payload.errors.join(' '));
        }
        if (files.length > 0) {
          setAndroidSharedFiles(files);
          setIsAndroidShareShopOpen(true);
        } else if (payload.errors.length === 0) {
          toast.error('No supported PDF, DOC, DOCX, JPG, PNG, or WEBP files were shared.');
        }
      } catch (error) {
        console.error('Could not read Android shared files:', error);
        if (isMounted) {
          toast.error(error instanceof Error ? error.message : 'Could not read the shared file.');
        }
      } finally {
        try {
          await SharedFiles.clearPendingShare();
          if (cachedUris.length > 0) {
            await SharedFiles.releaseFiles({ uris: cachedUris });
          }
        } catch (error) {
          console.warn('Could not clean up Android shared-file cache:', error);
        }
      }
    };

    const initializeShareListener = async () => {
      try {
        listener = await SharedFiles.addListener('sharedFiles', payload => {
          void receiveSharedFiles(payload);
        });
        const pendingShare = await SharedFiles.getPendingFiles();
        if (isMounted && (pendingShare.files.length > 0 || pendingShare.errors.length > 0)) {
          await receiveSharedFiles(pendingShare);
        }
      } catch (error) {
        console.error('Could not initialize Android share handling:', error);
        if (isMounted) {
          toast.error('Could not open the shared file. Please try sharing it again.');
        }
      }
    };

    void initializeShareListener();
    return () => {
      isMounted = false;
      if (listener) void listener.remove();
    };
  }, []);

  const handleAndroidShareShopSelect = (shopId: string) => {
    selectEnterprise(shopId);
    setActiveTab('upload');
    setCurrentView('upload');
    setIsAndroidShareShopOpen(false);
  };

  const cancelAndroidShare = () => {
    setIsAndroidShareShopOpen(false);
    setAndroidSharedFiles(null);
  };

  // Scroll to top automatically whenever route, view, or tab changes
  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
    const mainContainer = document.querySelector('main');
    if (mainContainer) mainContainer.scrollTop = 0;
  }, [currentView, activeTab]);

  // Verify PayU return parameters and open the locally saved order receipt.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const payStatus = params.get('payment_status');
    const txnid = params.get('txnid');
    const orderId = params.get('order_id');
    const errorMsg = params.get('error');
    const paymentReturnKey = `${payStatus}:${txnid}:${orderId}`;
    if (payStatus && handledPayUReturn.current !== paymentReturnKey) {
      handledPayUReturn.current = paymentReturnKey;
      window.history.replaceState({}, '', window.location.pathname);

      if (payStatus === 'success' && txnid && orderId) {
        const pendingOrder = orders.find(order => order.id === orderId);
        if (!pendingOrder) {
          toast.error(`Payment returned successfully, but the pending order could not be found. Contact support with transaction ID ${txnid}.`);
          setCurrentView('home');
        } else {
          void (async () => {
            const isVerified = await verifyPayUPaymentViaEdge({
              txnid,
              amount: pendingOrder.grandTotal,
              productinfo: pendingOrder.document.fileName,
              firstname: pendingOrder.customerName || 'Customer',
              email: 'customer@printon24.io',
              status: 'success',
              payu_payment_id: params.get('mihpayid') || undefined,
              order_id: orderId,
              shop_id: pendingOrder.enterpriseId,
              user_id: pendingOrder.userId
            });
            if (!isVerified) {
              toast.error('PayU could not confirm this payment yet. The order has not been marked paid.');
              setCurrentView('home');
              return;
            }

            const confirmation = await confirmOrderPayment(
              orderId,
              `PayU • Txn: ${txnid.slice(-8)}`,
              txnid
            );
            if (!confirmation) {
              toast.error(`Payment was confirmed, but the order could not be loaded. Contact support with transaction ID ${txnid}.`);
              return;
            }
            if (confirmation.persisted) {
              toast.success(`Payment completed! Receipt generated for ${confirmation.order.enterpriseName}.`);
            } else {
              toast.error(`Payment completed, but the order could not be saved. Contact support with transaction ID ${txnid}.`);
            }
            setActiveReceiptOrder(confirmation.order);
            setAutoDownloadReceiptOrderId(confirmation.order.id);
            setCurrentView('thermal_receipt');
            scheduleAppDownloadSuggestion();
          })();
        }
      } else if (payStatus === 'failed') {
        setPaymentFailure({
          txnid: txnid || '',
          orderId: orderId || '',
          reason: errorMsg || 'The transaction was cancelled or declined.'
        });
      } else if (payStatus === 'success') {
        toast.error('PayU returned an incomplete payment response. Please contact support.');
        setCurrentView('home');
      }
    }

    const shopLinkMatch = window.location.pathname.match(/^\/(?:shopkeeper|shop|terminal|counter)\/([^/]+)\/?$/i);
    const shopParam = params.get('shop') || params.get('shopId') || params.get('terminal') || params.get('qr');
    const shopCodeFromPath = shopLinkMatch?.[1];
    const shopCode = shopCodeFromPath || shopParam;
    if (!shopCode) return;

    const shopUrl = `${window.location.pathname}${window.location.search}`;
    if (handledShopUrls.has(shopUrl)) return;
    handledShopUrls.add(shopUrl);

    let decodedShopCode: string;
    try {
      decodedShopCode = decodeURIComponent(shopCode);
    } catch {
      toast.error('This shop link contains an invalid code.');
      return;
    }

    void verifyAndSelectShopByCode(decodedShopCode).then(result => {
      if (!result.success || !result.shop) {
        toast.error(result.message || 'This shop code was not found.');
        return;
      }

      setActiveTab('upload');
      setCurrentView('upload');
      toast.dismiss();
      toast.success(`Connected to ${result.shop.name} via ${shopCodeFromPath ? 'shop link' : 'QR scan'}!`);
      window.history.replaceState({}, '', '/');
    }).catch(error => {
      console.error('Unable to connect shop from URL:', error);
      toast.error('Unable to verify this shop right now. Please try again.');
    });
  }, [orders, confirmOrderPayment, setActiveReceiptOrder, verifyAndSelectShopByCode, scheduleAppDownloadSuggestion]);


  // BottomNav tab change (Mobile)
  const handleTabChange = (tab: TabType) => {
    setActiveTab(tab);
    setCurrentView(tab as ActiveView);
  };

  // Select enterprise from anywhere
  const handleSelectEnterprise = (enterpriseId: string) => {
    selectEnterprise(enterpriseId);
    setCurrentView('specific_enterprise');
  };

  const handleHeaderShopSelect = (enterpriseId: string) => {
    selectEnterprise(enterpriseId);
    setActiveTab('upload');
    setCurrentView('upload');
  };

  // View short receipt popup
  const handleViewShortReceipt = (order: PrintOrder) => {
    if (!isOrderReceiptAvailable(order)) {
      toast.error('Online payment is not confirmed yet. A receipt is not available.');
      return;
    }
    setShortReceiptOrder(order);
  };

  // Open full thermal receipt
  const handleOpenFullThermalReceipt = (order: PrintOrder) => {
    if (!isOrderReceiptAvailable(order)) {
      toast.error('Online payment is not confirmed yet. A receipt is not available.');
      return;
    }
    setActiveReceiptOrder(order);
    setAutoDownloadReceiptOrderId(null);
    setCurrentView('thermal_receipt');
  };

  // Handle direct navigation from Desktop Sidebar or Mobile Drawer
  const handleNavigatePage = (section: string) => {
    setSelectedDrawerSection(null);
    setIsDrawerOpen(false);

    switch (section) {
      case 'home':
        setCurrentView('home');
        setActiveTab('home');
        break;
      case 'upload':
      case 'my_prints':
        setCurrentView('upload');
        setActiveTab('upload');
        break;
      case 'receipts':
      case 'my_receipts':
        setCurrentView('my_receipts');
        break;
      case 'cancelled_orders':
        setCurrentView('cancelled_orders');
        break;
      case 'memberships':
        setCurrentView('profile');
        setActiveTab('profile');
        break;
      case 'reports':
      case 'report':
        setCurrentView('report');
        setActiveTab('report');
        break;
      case 'notifications':
        setIsNotificationsOpen(true);
        break;
      case 'how_to_use':
        setCurrentView('how_to_use');
        break;
      case 'start_business':
      case 'business':
        setCurrentView('start_business');
        break;
      case 'about':
      case 'about_us':
        setCurrentView('about_us');
        break;
      case 'privacy':
      case 'privacy_policy':
        setCurrentView('privacy_policy');
        break;
      case 'terms':
      case 'terms_conditions':
        setCurrentView('terms_conditions');
        break;
      case 'settings':
      case 'settings_preferences':
        setCurrentView('settings');
        break;
      case 'careers':
        setCurrentView('careers');
        break;
      case 'feedback':
      case 'feedback-ads':
      case 'feedback_ads':
        setCurrentView('feedback');
        break;
      case 'ads':
      case 'request_ads':
      case 'request-ads':
        setCurrentView('request_ads');
        break;
      case 'contact':
      case 'contact_us':
        setCurrentView('contact_us');
        break;
      default:
        setCurrentView('home');
        break;
    }
  };

  return (
    <div className={`min-h-screen bg-white text-slate-900 flex font-sans select-none antialiased ${Capacitor.isNativePlatform() ? 'native-app-shell' : ''}`}>
      {/* ========================================================= */}
      {/* DESKTOP VIEWPORT (≥ 768px): Left Sidebar + Main Content Column */}
      {/* ========================================================= */}
      <aside className="hidden md:flex flex-col w-64 shrink-0 border-r border-slate-100 bg-white sticky top-0 h-screen z-40">
        <DesktopSidebar
          activeNav={
            currentView === 'upload'
              ? 'upload'
              : currentView === 'my_receipts'
              ? 'receipts'
              : currentView === 'cancelled_orders'
              ? 'cancelled_orders'
              : currentView === 'report'
              ? 'reports'
              : currentView === 'profile'
              ? 'memberships'
              : currentView
          }
          currentView={currentView}
          onNavigate={handleNavigatePage}
        />
      </aside>
      {/* Main Dynamic Viewport Area */}
      <div className="flex-1 min-w-0 flex flex-col min-h-screen bg-white">
        {/* Desktop Top Header (Hidden on Mobile) */}
        <div className="hidden md:block sticky top-0 z-50 bg-white/95 backdrop-blur-sm border-b border-slate-100">
          <DesktopHeader
            onOpenUpload={() => {
              setCurrentView('upload');
              setActiveTab('upload');
            }}
            onOpenNotifications={() => setIsNotificationsOpen(true)}
            onOpenProfile={() => {
              setCurrentView('profile');
              setActiveTab('profile');
            }}
            onSelectEnterprise={handleHeaderShopSelect}
            onNavigate={(view) => {
              setCurrentView(view);
              if (['home', 'upload', 'receipts', 'profile'].includes(view)) {
                setActiveTab(view as any);
              }
            }}
          />
        </div>

        {/* Mobile Header (Hidden on Desktop) */}
        {currentView !== 'payment_return' && (
          <div className="md:hidden sticky top-0 z-50 bg-white/95 backdrop-blur-sm border-slate-100 border-[0px] border-solid border-[#ffffff]">
            <TopHeader
              onOpenDrawer={() => setIsDrawerOpen(true)}
              onOpenNotifications={() => setIsNotificationsOpen(true)}
              onSelectEnterprise={handleHeaderShopSelect}
              onSelectEnterpriseModal={() => setIsAllEnterprisesOpen(true)}
              className="md:hidden sticky top-0 z-50 bg-white/95 backdrop-blur-sm border-solid border-[#ffffff] border-[0px] border-[transparent]" />
          </div>
        )}

        {/* Dynamic Page Views */}
        <main className="flex-1 w-full pt-3 md:pt-6">
          {currentView === 'payment_return' && (
            <section className="mx-auto flex min-h-[calc(100dvh-5rem)] w-full max-w-2xl items-center justify-center px-4 py-8 sm:px-6">
              {paymentFailure ? (
                <div className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-6 text-center shadow-[0_20px_60px_-24px_rgba(15,23,42,0.22)] sm:p-8">
                  <div className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-full bg-red-50 text-[#FF1300]">
                    <CircleX className="h-9 w-9" strokeWidth={1.8} />
                  </div>
                  <p className="mb-2 text-xs font-bold uppercase tracking-[0.16em] text-[#FF1300]">
                    Payment status
                  </p>
                  <h1 className="text-2xl font-bold tracking-tight text-slate-900">
                    Payment not completed
                  </h1>
                  <p className="mx-auto mt-3 max-w-sm break-words text-sm leading-6 text-slate-600">
                    {paymentFailure.reason}
                  </p>

                  <div className="mt-6 grid gap-3 rounded-2xl bg-slate-50 p-4 text-left sm:grid-cols-2">
                    {(() => {
                      const failedOrder = orders.find(order => order.id === paymentFailure.orderId);
                      return failedOrder ? (
                        <div>
                          <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Amount</p>
                          <p className="mt-1 text-base font-bold text-slate-900">
                            ₹{failedOrder.grandTotal.toFixed(2)}
                          </p>
                        </div>
                      ) : null;
                    })()}
                    <div className="min-w-0">
                      <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Transaction ID</p>
                      <p className="mt-1 break-all text-sm font-semibold text-slate-800">
                        {paymentFailure.txnid || 'Not available'}
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      if (!restoreOrderForCheckout(paymentFailure.orderId)) {
                        toast.error('The previous checkout could not be restored. Please upload your documents again.');
                        setActiveTab('upload');
                        setCurrentView('upload');
                        return;
                      }
                      setActiveTab('upload');
                      setCurrentView('checkout');
                    }}
                    className="mt-6 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#FF1300] px-5 py-3 text-sm font-bold text-white transition-colors hover:bg-red-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF1300] focus-visible:ring-offset-2"
                  >
                    <ArrowLeft className="h-4 w-4" />
                    Back to Payout & Checkout
                  </button>
                </div>
              ) : (
                <div className="w-full max-w-sm rounded-3xl border border-slate-200 bg-white p-8 text-center shadow-sm">
                  <div className="mx-auto mb-5 flex h-12 w-12 items-center justify-center rounded-full bg-emerald-50 text-emerald-600">
                    <CircleCheck className="h-7 w-7" />
                  </div>
                  <div className="mx-auto mb-5 h-1 w-20 overflow-hidden rounded-full bg-slate-100">
                    <div className="h-full w-1/2 animate-pulse rounded-full bg-emerald-500" />
                  </div>
                  <h1 className="text-lg font-bold text-slate-900">Confirming your payment</h1>
                  <p className="mt-2 text-sm leading-6 text-slate-500">
                    Payment received. Please wait while we verify it and prepare your receipt.
                  </p>
                </div>
              )}
            </section>
          )}

          {/* 1. Home View */}
          {currentView === 'home' && (
            <>
              {/* Desktop Home Dashboard matching Image 1 */}
              <div className="hidden md:block">
                <DesktopHomeView
                  onSelectEnterprise={handleSelectEnterprise}
                  onOpenUpload={() => {
                    setActiveTab('upload');
                    setCurrentView('upload');
                  }}
                  onViewReceipt={handleViewShortReceipt}
                  onOpenSeeAllEnterprises={() => setIsAllEnterprisesOpen(true)}
                  onOpenMemberships={() => {
                    setActiveTab('profile');
                    setCurrentView('profile');
                  }}
                />
              </div>

              {/* Mobile Home Dashboard (Kept intact for Mobile) */}
              <div className="md:hidden">
                <HomeView
                  onSelectEnterprise={handleSelectEnterprise}
                  onOpenUpload={() => {
                    setActiveTab('upload');
                    setCurrentView('upload');
                  }}
                  onViewReceipt={handleViewShortReceipt}
                  onOpenSeeAllEnterprises={() => setIsAllEnterprisesOpen(true)}
                  onOpenOffers={() => setIsAllEnterprisesOpen(true)}
                />
              </div>
            </>
          )}

          {/* 2. Specific Enterprise View */}
          {currentView === 'specific_enterprise' && (
            <SpecificEnterpriseView
              onBack={() => {
                setCurrentView('home');
                setActiveTab('home');
              }}
              onOpenUpload={() => {
                setActiveTab('upload');
                setCurrentView('upload');
              }}
              onViewReceipt={handleViewShortReceipt}
            />
          )}

          {/* 3. Upload & Configure View */}
          {currentView === 'upload' && (
            <UploadConfigurationView
              onProceedToCheckout={() => setCurrentView('checkout')}
              preserveSessionOnMount={preserveUploadSessionOnMount}
              onSessionPreserved={() => setPreserveUploadSessionOnMount(false)}
              sharedFiles={androidSharedFiles}
              onSharedFilesHandled={() => setAndroidSharedFiles(null)}
              onBackToHome={() => {
                setActiveTab('home');
                setCurrentView('home');
              }}
            />
          )}

          {/* 4. Scanner View (Desktop Code Entry / Mobile Camera) */}
          {currentView === 'scan' && (
            <ScanView
              onProceedToUpload={() => {
                setActiveTab('upload');
                setCurrentView('upload');
              }}
            />
          )}

          {/* 5. Checkout View */}
          {currentView === 'checkout' && (
            <CheckoutView
              onBack={() => {
                setPreserveUploadSessionOnMount(true);
                setCurrentView('upload');
              }}
              onOrderSuccess={order => {
                setActiveReceiptOrder(order);
                setAutoDownloadReceiptOrderId(order.id);
                setCurrentView('thermal_receipt');
                scheduleAppDownloadSuggestion();
              }}
            />
          )}

          {/* 6. Thermal Tax Receipt View */}
          {currentView === 'thermal_receipt' && activeReceiptOrder && (
            <ThermalReceiptView
              order={activeReceiptOrder}
              autoDownload={autoDownloadReceiptOrderId === activeReceiptOrder.id}
              onBackToHome={() => {
                setAutoDownloadReceiptOrderId(null);
                setActiveTab('home');
                setCurrentView('home');
              }}
              onNewPrint={() => {
                setAutoDownloadReceiptOrderId(null);
                setActiveTab('upload');
                setCurrentView('upload');
              }}
            />
          )}

          {/* 7. Report & Analytics View */}
          {currentView === 'report' && (
            <ReportAnalyticsView
              onViewReceipt={handleViewShortReceipt}
              onBackToHome={() => {
                setActiveTab('home');
                setCurrentView('home');
              }}
              onOpenMyReceipts={() => handleNavigatePage('my_receipts')}
            />
          )}

          {/* 8. My Receipts Dedicated View */}
          {currentView === 'my_receipts' && (
            <MyReceiptsView
              onViewReceipt={handleOpenFullThermalReceipt}
              onOpenUpload={() => {
                setActiveTab('upload');
                setCurrentView('upload');
              }}
            />
          )}

          {currentView === 'cancelled_orders' && (
            <CancelledOrdersView
              onBackToHome={() => handleNavigatePage('home')}
              onAuthenticated={() => setCurrentView('cancelled_orders')}
            />
          )}

          {/* 8. Profile View */}
          {currentView === 'profile' && (
            <ProfileView
              onOpenSettings={() => setCurrentView('settings')}
              onConnectShop={handleSelectEnterprise}
            />
          )}

          {/* 9. Dedicated Full Pages for Left Menu */}
          {currentView === 'about_us' && (
            <AboutUsView onBackToHome={() => setCurrentView('home')} />
          )}

          {currentView === 'privacy_policy' && (
            <PrivacyPolicyView onBackToHome={() => setCurrentView('home')} />
          )}

          {currentView === 'terms_conditions' && (
            <TermsConditionsView onBackToHome={() => setCurrentView('home')} />
          )}

          {currentView === 'settings' && (
            <SettingsPreferencesView onBackToHome={() => setCurrentView('home')} />
          )}

          {currentView === 'careers' && (
            <CareersView onBackToHome={() => setCurrentView('home')} />
          )}

          {currentView === 'feedback' && (
            <FeedbackView onBackToHome={() => setCurrentView('home')} />
          )}

          {currentView === 'request_ads' && (
            <RequestAdsView onBackToHome={() => setCurrentView('home')} />
          )}

          {currentView === 'contact_us' && (
            <ContactUsView onBackToHome={() => setCurrentView('home')} />
          )}

          {currentView === 'how_to_use' && (
            <HowToUseView onBackToHome={() => setCurrentView('home')} />
          )}
        </main>

        {/* Global Bottom Navigation (Mobile Only) */}
        {currentView !== 'payment_return' && (
          <div className="md:hidden">
            <BottomNav
              activeTab={activeTab}
              onChangeTab={handleTabChange}
            />
          </div>
        )}
      </div>
      {/* Global Modals & Overlays */}
      <NavigationDrawer
        isOpen={isDrawerOpen}
        onClose={() => setIsDrawerOpen(false)}
        onNavigate={handleNavigatePage}
      />
      <NotificationsModal
        isOpen={isNotificationsOpen}
        onClose={() => setIsNotificationsOpen(false)}
      />
      <AppDownloadSuggestionModal
        isOpen={isAppDownloadSuggestionOpen}
        onClose={() => setIsAppDownloadSuggestionOpen(false)}
      />
      <AllEnterprisesModal
        isOpen={isAllEnterprisesOpen}
        onClose={() => setIsAllEnterprisesOpen(false)}
        onSelectEnterprise={handleSelectEnterprise}
      />
      <AndroidShareShopDialog
        open={isAndroidShareShopOpen}
        onOpenChange={open => {
          if (!open) cancelAndroidShare();
          else setIsAndroidShareShopOpen(true);
        }}
        onSelectShop={handleAndroidShareShopSelect}
      />
      <ShortViewReceiptModal
        order={shortReceiptOrder}
        isOpen={!!shortReceiptOrder}
        onClose={() => setShortReceiptOrder(null)}
        onOpenFullThermalReceipt={(order: PrintOrder) => {
          setShortReceiptOrder(null);
          handleOpenFullThermalReceipt(order);
        }}
      />
      {/* Cookie Consent Banner placed right above the bottom navigation bar */}
      <CookieConsentBanner />
      {/* Global Authentication Modal for Protected Actions */}
      <AuthModal
        isOpen={isAuthModalOpen}
        onClose={() => {
          sessionStorage.removeItem(POST_AUTH_VIEW_KEY);
          closeAuthModal();
        }}
        title={authModalTitle}
        subtitle={authModalSubtitle}
      />
    </div>
  );
};

export const PrintPerfectApp: React.FC = () => {
  const context = useContext(PrintPerfectContext);
  if (!context) {
    return (
      <PrintPerfectProvider>
        <PrintPerfectAppContent />
      </PrintPerfectProvider>
    );
  }
  return <PrintPerfectAppContent />;
};
