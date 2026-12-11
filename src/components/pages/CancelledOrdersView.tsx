import {
  AlertCircle,
  CheckCircle2,
  Clock3,
  CreditCard,
  LoaderCircle,
  LogIn,
  RotateCcw,
  Store,
  XCircle
} from 'lucide-react';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { usePrintPerfect } from '../../contexts/PrintPerfectContext';
import { supabase } from '../../db/supabase';
import { getUserOrders, requestPrintOrderRefund, type DbPrintOrder } from '../../services/api';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '../ui/dialog';

interface CancelledOrdersViewProps {
  onBackToHome: () => void;
  onAuthenticated: () => void;
}

const refundStages = [
  { status: 'requested', label: 'Refund requested' },
  { status: 'approved', label: 'Approved by Super Admin' },
  { status: 'processing', label: 'Refund processing' },
  { status: 'succeeded', label: 'Refund successful' }
] as const;

const refundStatusLabels: Record<string, string> = {
  eligible: 'Eligible for Refund',
  requested: 'Refund Requested',
  approved: 'Approved',
  processing: 'Processing',
  succeeded: 'Refund Successful',
  rejected: 'Refund Not Approved'
};

const onlinePaymentMethods = new Set([
  'payu',
  'payu online',
  'razorpay',
  'razorpay online',
  'razorpay_online',
  'online payment',
  'online payment / payu'
]);

function isOnlinePaidOrder(order: DbPrintOrder): boolean {
  const paymentMethod = order.paymentMethod.trim().toLowerCase();
  const paymentStatus = order.paymentStatus.trim().toLowerCase();
  return paymentStatus === 'paid' && onlinePaymentMethods.has(paymentMethod);
}

function formatOrderDate(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? value
    : date.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
}

export const CancelledOrdersView: React.FC<CancelledOrdersViewProps> = ({ onBackToHome, onAuthenticated }) => {
  const { user, openAuthModal } = usePrintPerfect();
  const [orders, setOrders] = useState<DbPrintOrder[]>([]);
  const [selectedOrder, setSelectedOrder] = useState<DbPrintOrder | null>(null);
  const [loading, setLoading] = useState(true);
  const [requestingRefund, setRequestingRefund] = useState(false);

  const refreshOrders = useCallback(async () => {
    if (!user.isAuthenticated || user.isGuest) {
      setOrders([]);
      setLoading(false);
      return;
    }

    try {
      const userOrders = await getUserOrders(user.id);
      const cancelledOrders = userOrders.filter(order => order.orderStatus.toLowerCase() === 'cancelled');
      setOrders(cancelledOrders);
      setSelectedOrder(current => current
        ? cancelledOrders.find(order => order.id === current.id) || current
        : null);
    } finally {
      setLoading(false);
    }
  }, [user.id, user.isAuthenticated, user.isGuest]);

  useEffect(() => {
    void refreshOrders();
    if (!user.isAuthenticated || user.isGuest) return;

    const channel = supabase
      .channel(`cancelled-orders-${user.id}`)
      .on('postgres_changes', {
        event: '*',
        schema: 'public',
        table: 'print_orders',
        filter: `user_id=eq.${user.id}`
      }, () => {
        void refreshOrders();
      })
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [refreshOrders, user.id, user.isAuthenticated, user.isGuest]);

  const groupedOrders = useMemo(() => ({
    apm: orders.filter(order => order.serviceMode === 'Self-Service'),
    counter: orders.filter(order => order.serviceMode !== 'Self-Service')
  }), [orders]);

  const handleRefundRequest = async () => {
    if (!selectedOrder) return;
    setRequestingRefund(true);
    try {
      const updated = await requestPrintOrderRefund(selectedOrder.id, user.id);
      if (!updated) {
        toast.error('This refund request has already changed. The latest order status has been loaded.');
        await refreshOrders();
        return;
      }
      toast.success('Refund request sent to the Super Admin for review.');
      await refreshOrders();
    } catch (error) {
      console.error('Could not request a refund:', error);
      toast.error('Could not send your refund request. Please try again.');
    } finally {
      setRequestingRefund(false);
    }
  };

  const renderOrders = (items: DbPrintOrder[]) => {
    if (items.length === 0) {
      return (
        <div className="rounded-2xl border border-dashed border-slate-200 bg-white px-5 py-8 text-center text-sm text-slate-500">
          No cancelled orders in this section.
        </div>
      );
    }

    return items.map(order => {
      const refundStatus = order.refundStatus?.toLowerCase() || '';
      const onlinePaid = isOnlinePaidOrder(order);
      const statusLabel = onlinePaid
        ? refundStatusLabels[refundStatus] || 'Refund status unavailable'
        : 'Not eligible for online refund';

      return (
        <button
          key={order.id}
          type="button"
          onClick={() => setSelectedOrder(order)}
          className="w-full rounded-2xl border border-slate-200 bg-white p-4 text-left shadow-sm transition hover:border-red-200 hover:shadow-md sm:p-5"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="truncate text-sm font-bold text-slate-900">{order.shopName || 'Print shop'}</p>
              <p className="mt-1 truncate text-xs text-slate-500">{order.documentName}</p>
            </div>
            <span className={`shrink-0 rounded-full px-2.5 py-1 text-[10px] font-bold ${
              onlinePaid && refundStatus
                ? 'bg-emerald-50 text-emerald-700'
                : 'bg-slate-100 text-slate-600'
            }`}>
              {statusLabel}
            </span>
          </div>
          <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-[11px] text-slate-500">
            <span>Order #{order.orderNumber}</span>
            <span>{formatOrderDate(order.cancelledAt || order.createdAt)}</span>
            <span className="font-semibold text-slate-700">₹{order.grandTotal.toFixed(2)}</span>
            <span>{order.serviceMode === 'Self-Service' ? 'APM / Self-Service' : 'Counter Service'}</span>
          </div>
        </button>
      );
    });
  };

  const selectedRefundStatus = selectedOrder?.refundStatus?.toLowerCase() || '';
  const isRefundEligible = Boolean(selectedOrder && isOnlinePaidOrder(selectedOrder));
  const activeStageIndex = refundStages.findIndex(stage => stage.status === selectedRefundStatus);

  return (
    <div className="mx-auto w-full max-w-5xl space-y-6 px-4 pb-28 pt-5 lg:max-w-none lg:px-2">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="flex items-center gap-2 text-xl font-extrabold text-slate-900">
            <XCircle className="h-6 w-6 text-[#FF1300]" />
            My Orders Cancelled
          </h1>
          <p className="mt-1 max-w-2xl text-sm text-slate-500">
            Orders still queued after 8 hours are cancelled automatically. Online-paid orders can request a refund.
          </p>
        </div>
      </header>

      {(!user.isAuthenticated || user.isGuest) ? (
        <div className="flex flex-col items-center rounded-3xl border border-slate-200 bg-white px-6 py-10 text-center shadow-sm sm:py-12">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-red-50 text-[#FF1300]">
            <RotateCcw className="h-7 w-7" />
          </div>
          <h2 className="mt-5 text-base font-extrabold text-slate-900">Sign in to view your cancelled orders</h2>
          <p className="mt-2 max-w-sm text-sm leading-6 text-slate-500">
            Sign in to track order cancellations and check the status of any eligible online refund.
          </p>
          <button
            type="button"
            onClick={() => {
              sessionStorage.setItem('printon24_post_auth_view', 'cancelled_orders');
              openAuthModal(
                () => {
                  sessionStorage.removeItem('printon24_post_auth_view');
                  onAuthenticated();
                },
                'Sign In to printOn24',
                'Sign in to view your cancelled orders and track eligible refund requests.'
              );
            }}
            className="mt-6 inline-flex items-center gap-2 rounded-xl bg-[#FF1300] px-5 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-[#E01100] active:scale-[0.98]"
          >
            <LogIn className="h-4 w-4" />
            Sign In
          </button>
        </div>
      ) : loading ? (
        <div className="flex items-center justify-center gap-2 rounded-2xl bg-white py-12 text-sm text-slate-500">
          <LoaderCircle className="h-5 w-5 animate-spin" />
          Loading cancelled orders...
        </div>
      ) : (
        <>
          <section className="space-y-3">
            <h2 className="flex items-center gap-2 text-sm font-bold text-slate-800">
              <CreditCard className="h-4 w-4 text-[#FF1300]" />
              APM / Self-Service
              <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] text-slate-500">{groupedOrders.apm.length}</span>
            </h2>
            {renderOrders(groupedOrders.apm)}
          </section>
          <section className="space-y-3">
            <h2 className="flex items-center gap-2 text-sm font-bold text-slate-800">
              <Store className="h-4 w-4 text-[#FF1300]" />
              Counter Service
              <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] text-slate-500">{groupedOrders.counter.length}</span>
            </h2>
            {renderOrders(groupedOrders.counter)}
          </section>
          {orders.length === 0 && (
            <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center">
              <CheckCircle2 className="mx-auto h-8 w-8 text-emerald-500" />
              <p className="mt-3 text-sm font-semibold text-slate-800">No cancelled orders</p>
              <p className="mt-1 text-xs text-slate-500">Your cancelled orders and refund updates will appear here.</p>
              <button type="button" onClick={onBackToHome} className="mt-4 text-xs font-bold text-[#FF1300] hover:underline">
                Back to Home
              </button>
            </div>
          )}
        </>
      )}

      <Dialog open={Boolean(selectedOrder)} onOpenChange={open => !open && setSelectedOrder(null)}>
        <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-lg">
          {selectedOrder && (
            <>
              <DialogHeader>
                <DialogTitle>Order #{selectedOrder.orderNumber}</DialogTitle>
              </DialogHeader>
              <div className="space-y-4">
                <div className="rounded-xl bg-slate-50 p-4 text-sm">
                  <p className="font-semibold text-slate-900">{selectedOrder.shopName}</p>
                  <p className="mt-1 text-xs text-slate-500">{selectedOrder.documentName}</p>
                  <p className="mt-2 text-xs text-slate-600">Cancelled {formatOrderDate(selectedOrder.cancelledAt || selectedOrder.createdAt)}</p>
                  <p className="mt-1 font-bold text-slate-800">Total: ₹{selectedOrder.grandTotal.toFixed(2)}</p>
                </div>

                {isRefundEligible ? (
                  <div className="space-y-4">
                    <div className="flex items-start gap-2 rounded-xl border border-blue-100 bg-blue-50 p-3 text-xs text-blue-800">
                      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                      Online payment detected. Refund status is managed by the Super Admin.
                    </div>
                    <div className="space-y-3">
                      {refundStages.map((stage, index) => {
                        const complete = activeStageIndex >= index;
                        const isCurrent = activeStageIndex === index;
                        return (
                          <div key={stage.status} className="flex items-center gap-3">
                            <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full ${
                              complete ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-400'
                            }`}>
                              {stage.status === 'processing' && isCurrent
                                ? <LoaderCircle className="h-4 w-4 animate-spin" />
                                : complete
                                  ? <CheckCircle2 className="h-4 w-4" />
                                  : <Clock3 className="h-4 w-4" />}
                            </span>
                            <span className={`text-xs ${complete ? 'font-semibold text-slate-800' : 'text-slate-400'}`}>
                              {stage.label}
                            </span>
                          </div>
                        );
                      })}
                      {selectedRefundStatus === 'rejected' && (
                        <div className="flex items-center gap-3 text-rose-700">
                          <XCircle className="h-6 w-6" />
                          <span className="text-xs font-semibold">Refund request was not approved.</span>
                        </div>
                      )}
                    </div>
                    {selectedRefundStatus === 'eligible' && (
                      <button
                        type="button"
                        onClick={() => void handleRefundRequest()}
                        disabled={requestingRefund}
                        className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#FF1300] px-4 py-3 text-sm font-bold text-white hover:bg-[#E01100] disabled:opacity-60"
                      >
                        {requestingRefund
                          ? <LoaderCircle className="h-4 w-4 animate-spin" />
                          : <RotateCcw className="h-4 w-4" />}
                        Request Refund
                      </button>
                    )}
                    {selectedRefundStatus === 'requested' && (
                      <p className="rounded-xl bg-amber-50 p-3 text-xs text-amber-800">Your request is waiting for Super Admin approval.</p>
                    )}
                  </div>
                ) : (
                  <div className="rounded-xl bg-slate-100 p-3 text-xs text-slate-600">
                    This order was not paid online, so it is not eligible for an online refund.
                  </div>
                )}
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
};
