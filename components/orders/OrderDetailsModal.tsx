'use client';

import { useState, useEffect } from 'react';
import {
  Order,
  OrderStatus,
  OrderStatusHistoryItem,
  UpdateOrderStatusDTO,
  Return,
} from '@/app/types/orders';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { Input } from '@/components/ui/input';
import { Checkbox } from '@/components/ui/checkbox';
import { Separator } from '@/components/ui/separator';
import {
  Package,
  Truck,
  Calendar,
  CalendarClock,
  Wallet,
  User,
  MapPin,
  FileText,
  Clock,
  CheckCircle2,
  Pencil,
  RotateCcw,
} from 'lucide-react';
import { toast } from 'sonner';
import { handleFormKeyDown } from '@/lib/utils/formKeyboard';
import { getContrastTextColor } from '@/lib/utils';
import ReturnModal from './ReturnModal';

interface OrderDetailsModalProps {
  open: boolean;
  onClose: () => void;
  orderId: string;
  statuses: OrderStatus[];
  onEdit?: () => void;
}

export default function OrderDetailsModal({
  open,
  onClose,
  orderId,
  statuses,
  onEdit,
}: OrderDetailsModalProps) {
  const [order, setOrder] = useState<Order | null>(null);
  const [history, setHistory] = useState<OrderStatusHistoryItem[]>([]);
  const [returns, setReturns] = useState<Return[]>([]);
  const [loading, setLoading] = useState(true);
  const [updatingStatus, setUpdatingStatus] = useState(false);
  const [showReturnModal, setShowReturnModal] = useState(false);
  const [bottomTab, setBottomTab] = useState<'history' | 'returns'>('history');

  const [newStatusId, setNewStatusId] = useState('');
  const [comment, setComment] = useState('');
  const [showItemDetails, setShowItemDetails] = useState(false);

  // Сборка и выдача
  const [scheduledHandoverAt, setScheduledHandoverAt] = useState('');
  const [handoverNote, setHandoverNote] = useState('');
  const [savingSchedule, setSavingSchedule] = useState(false);
  const [togglingItemId, setTogglingItemId] = useState<number | null>(null);

  useEffect(() => {
    if (open && orderId) {
      fetchOrderDetails();
      fetchHistory();
      fetchReturns();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, orderId]);

  const fetchOrderDetails = async (silent = false) => {
    try {
      if (!silent) setLoading(true);
      const res = await fetch(`/api/orders/${orderId}`);
      if (res.ok) {
        const data = await res.json();
        setOrder(data);
        setNewStatusId(data.orderStatus_id.toString());
        // sync handover form
        if (data.scheduledHandoverAt) {
          const d = new Date(data.scheduledHandoverAt);
          const pad = (n: number) => String(n).padStart(2, '0');
          setScheduledHandoverAt(
            `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
          );
        } else {
          setScheduledHandoverAt('');
        }
        setHandoverNote(data.handoverNote ?? '');
      } else if (!silent) {
        toast.error('Ошибка загрузки заказа');
      }
    } catch (error) {
      console.error('Error fetching order:', error);
      if (!silent) toast.error('Ошибка загрузки заказа');
    } finally {
      if (!silent) setLoading(false);
    }
  };

  const fetchHistory = async () => {
    try {
      const res = await fetch(`/api/orders/${orderId}/history`);
      if (res.ok) {
        const data = await res.json();
        setHistory(data);
      }
    } catch (error) {
      console.error('Error fetching history:', error);
    }
  };

  const fetchReturns = async () => {
    try {
      const res = await fetch(`/api/returns?order_id=${orderId}`);
      if (res.ok) {
        const data = await res.json();
        setReturns(data);
      }
    } catch (error) {
      console.error('Error fetching returns:', error);
    }
  };

  const handleReturnStatusUpdate = async (returnId: string, returnStatus_id: number) => {
    try {
      const res = await fetch(`/api/returns/${returnId}/status`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ returnStatus_id }),
      });

      if (res.ok) {
        toast.success('Статус возврата обновлён');
        fetchReturns();
      } else {
        const error = await res.json();
        toast.error(error.error || 'Ошибка обновления статуса возврата');
      }
    } catch {
      toast.error('Ошибка обновления статуса возврата');
    }
  };

  const handleSaveSchedule = async () => {
    try {
      setSavingSchedule(true);
      const res = await fetch(`/api/orders/${orderId}/schedule`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          scheduledHandoverAt: scheduledHandoverAt ? new Date(scheduledHandoverAt).toISOString() : null,
          handoverNote: handoverNote || null,
        }),
      });
      if (res.ok) {
        toast.success('Выдача обновлена');
        fetchOrderDetails(true);
      } else {
        const error = await res.json();
        toast.error(error.error || 'Ошибка сохранения');
      }
    } catch (error) {
      console.error('Error saving schedule:', error);
      toast.error('Ошибка сохранения');
    } finally {
      setSavingSchedule(false);
    }
  };

  const handleTogglePick = async (itemId: number, picked: boolean) => {
    // оптимистично отметим в UI
    setTogglingItemId(itemId);
    setOrder((prev) =>
      prev
        ? {
            ...prev,
            orderItems: prev.orderItems?.map((it) =>
              it.id === itemId ? { ...it, pickedAt: picked ? new Date().toISOString() : null } : it
            ),
          }
        : prev
    );
    try {
      const res = await fetch(`/api/orders/${orderId}/items/${itemId}/pick`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ picked }),
      });
      if (!res.ok) {
        const error = await res.json();
        toast.error(error.error || 'Ошибка обновления сборки');
        fetchOrderDetails(true); // откатить из БД
      }
    } catch (error) {
      console.error('Error toggling pick:', error);
      toast.error('Ошибка обновления сборки');
      fetchOrderDetails(true);
    } finally {
      setTogglingItemId(null);
    }
  };

  const handleStatusUpdate = async () => {
    if (!newStatusId) {
      toast.error('Выберите новый статус');
      return;
    }

    if (newStatusId === order?.orderStatus_id.toString()) {
      toast.error('Выберите другой статус');
      return;
    }

    try {
      setUpdatingStatus(true);

      const updateData: UpdateOrderStatusDTO = {
        orderStatus_id: parseInt(newStatusId),
        comment,
      };

      const res = await fetch(`/api/orders/${orderId}/status`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(updateData),
      });

      if (res.ok) {
        toast.success('Статус успешно обновлен');
        setComment('');
        fetchOrderDetails(true);
        fetchHistory();
      } else {
        const error = await res.json();
        toast.error(error.error || 'Ошибка обновления статуса');
      }
    } catch (error) {
      console.error('Error updating status:', error);
      toast.error('Ошибка обновления статуса');
    } finally {
      setUpdatingStatus(false);
    }
  };

  const formatDate = (date: Date | string) => {
    return new Date(date).toLocaleDateString('ru-RU', {
      day: '2-digit',
      month: '2-digit',
      year: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  const formatCurrency = (amount: number | null) => {
    if (amount === null) return '—';
    return new Intl.NumberFormat('ru-RU', {
      minimumFractionDigits: 0,
      maximumFractionDigits: 2,
    }).format(amount);
  };

  const getStatusBadge = (status?: OrderStatus) => {
    if (!status) return null;
    return (
      <Badge
        style={{
          backgroundColor: status.hexColor,
          color: getContrastTextColor(status.hexColor),
        }}
      >
        {status.name}
      </Badge>
    );
  };

  if (loading) {
    return (
      <Dialog open={open} onOpenChange={onClose}>
        <DialogContent className="max-w-4xl">
          <DialogHeader>
            <DialogTitle>Детали заказа</DialogTitle>
          </DialogHeader>
          <div className="flex items-center justify-center py-8">
            Загрузка...
          </div>
        </DialogContent>
      </Dialog>
    );
  }

  if (!order) {
    return null;
  }

  return (
    <>
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
        <DialogHeader className="pr-8">
          <div className="flex items-start justify-between gap-4">
            <div>
              <DialogTitle>Детали заказа #{order.id.substring(0, 8)}</DialogTitle>
              <DialogDescription>
                Информация о заказе и история изменений
              </DialogDescription>
            </div>
            {onEdit && (
              <Button
                variant="outline"
                size="sm"
                onClick={onEdit}
                className="gap-2 flex-shrink-0"
              >
                <Pencil className="h-4 w-4" />
                Редактировать
              </Button>
            )}
          </div>
        </DialogHeader>

        <div className="space-y-6">
          {/* Основная информация */}
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-3">
              <div className="flex items-start gap-2">
                <User className="h-4 w-4 mt-1 text-muted-foreground" />
                <div>
                  <div className="text-sm font-medium">Клиент</div>
                  <div className="text-sm">{order.client?.name}</div>
                  <div className="text-xs text-muted-foreground">
                    {order.client?.fullName}
                  </div>
                </div>
              </div>

              <div className="flex items-start gap-2">
                <Calendar className="h-4 w-4 mt-1 text-muted-foreground" />
                <div>
                  <div className="text-sm font-medium">Создан</div>
                  <div className="text-sm">{formatDate(order.createdAt)}</div>
                </div>
              </div>

              {order.deliveryMethod && (
                <div className="flex items-start gap-2">
                  <Truck className="h-4 w-4 mt-1 text-muted-foreground" />
                  <div>
                    <div className="text-sm font-medium">Доставка</div>
                    <div className="text-sm">{order.deliveryMethod.name}</div>
                    {order.trackingNumber && (
                      <div className="text-xs text-muted-foreground">
                        ТТН: {order.trackingNumber}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {order.deliveryAddress && (
                <div className="flex items-start gap-2">
                  <MapPin className="h-4 w-4 mt-1 text-muted-foreground" />
                  <div>
                    <div className="text-sm font-medium">Адрес доставки</div>
                    <div className="text-sm">{order.deliveryAddress}</div>
                  </div>
                </div>
              )}
            </div>

            <div className="space-y-3">
              <div className="flex items-start gap-2">
                <CheckCircle2 className="h-4 w-4 mt-1 text-muted-foreground" />
                <div>
                  <div className="text-sm font-medium">Статус</div>
                  <div className="mt-1">{getStatusBadge(order.orderStatus)}</div>
                </div>
              </div>

              <div className="flex items-start gap-2">
                <Wallet className="h-4 w-4 mt-1 text-muted-foreground" />
                <div>
                  <div className="text-sm font-medium">Сумма заказа</div>
                  <div className="text-lg font-bold">
                    {formatCurrency(order.totalAmount)}
                  </div>
                  {order.discount > 0 && (
                    <div className="text-xs text-green-600">
                      Скидка: -{formatCurrency(order.discount)}
                    </div>
                  )}
                </div>
              </div>

              {order.issuedAt && (
                <div className="flex items-start gap-2">
                  <Package className="h-4 w-4 mt-1 text-muted-foreground" />
                  <div>
                    <div className="text-sm font-medium">Выдан</div>
                    <div className="text-sm">{formatDate(order.issuedAt)}</div>
                  </div>
                </div>
              )}

              {order.paidAt && (
                <div className="flex items-start gap-2">
                  <CheckCircle2 className="h-4 w-4 mt-1 text-green-600" />
                  <div>
                    <div className="text-sm font-medium">Оплачен</div>
                    <div className="text-sm">{formatDate(order.paidAt)}</div>
                  </div>
                </div>
              )}

              {order.notes && (
                <div className="flex items-start gap-2">
                  <FileText className="h-4 w-4 mt-1 text-muted-foreground" />
                  <div>
                    <div className="text-sm font-medium">Примечания</div>
                    <div className="text-sm text-muted-foreground">
                      {order.notes}
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>

          <Separator />

          {/* Позиции заказа */}
          <div>
            {(() => {
              const items = order.orderItems ?? [];
              const total = items.length;
              const picked = items.filter((i) => i.pickedAt).length;
              const allPicked = total > 0 && picked === total;
              const canPick = !order.orderStatus?.isLast && !order.cancelledAt;
              return (
                <>
                  <div className="flex items-center justify-between mb-3">
                    <h3 className="font-semibold flex items-center gap-2">
                      <Package className="h-4 w-4" />
                      Позиции ({total})
                      <Badge
                        variant={allPicked ? 'default' : 'secondary'}
                        className={allPicked ? 'bg-emerald-600 hover:bg-emerald-600' : ''}
                      >
                        собрано {picked}/{total}
                      </Badge>
                    </h3>
                    <label className="flex items-center gap-2 text-sm text-muted-foreground cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={showItemDetails}
                        onChange={(e) => setShowItemDetails(e.target.checked)}
                        className="h-4 w-4 rounded border-gray-300"
                      />
                      Доп. инфо
                    </label>
                  </div>
                  <div className="space-y-2">
                    {items.map((item) => {
                      const isPicked = !!item.pickedAt;
                      return (
                        <div
                          key={item.id}
                          className={`border rounded-lg p-3 space-y-1 transition-colors ${
                            isPicked ? 'bg-emerald-50/50 border-emerald-200 dark:bg-emerald-950/20 dark:border-emerald-900' : ''
                          }`}
                        >
                          <div className="flex justify-between items-start gap-3">
                            <div className="flex items-start gap-3 flex-1 min-w-0">
                              {canPick && (
                                <Checkbox
                                  checked={isPicked}
                                  disabled={togglingItemId === item.id}
                                  onCheckedChange={(checked) =>
                                    handleTogglePick(item.id, checked === true)
                                  }
                                  className="mt-1"
                                  aria-label={isPicked ? 'Снять отметку «собрано»' : 'Отметить «собрано»'}
                                />
                              )}
                              <div className="flex-1 min-w-0">
                                <div className={`font-medium ${isPicked ? 'line-through text-muted-foreground' : ''}`}>
                                  {item.article}
                                </div>
                                {showItemDetails && (
                                  <>
                                    <div className="text-sm text-muted-foreground">{item.description}</div>
                                    {item.autopart?.brand && (
                                      <div className="text-xs text-muted-foreground">
                                        Бренд: {item.autopart.brand.name}
                                      </div>
                                    )}
                                  </>
                                )}
                                {isPicked && item.pickedAt && (
                                  <div className="mt-0.5 text-xs text-emerald-700 dark:text-emerald-400">
                                    собрано {formatDate(item.pickedAt)}
                                  </div>
                                )}
                              </div>
                            </div>
                            <div className="text-right shrink-0 ml-4">
                              <div className="text-base font-semibold text-foreground">
                                {item.quantity} × {formatCurrency(item.item_final_price)}
                              </div>
                              <div className="font-extrabold text-xl text-foreground">
                                {formatCurrency(item.item_final_price * item.quantity)}
                              </div>
                            </div>
                          </div>
                          {showItemDetails && (
                            <div className="text-xs text-muted-foreground">Склад: {item.warehouse?.name}</div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </>
              );
            })()}
          </div>

          <Separator />

          {/* Выдача */}
          {!order.orderStatus?.isLast && !order.cancelledAt && (
            <div className="space-y-3" onKeyDown={handleFormKeyDown}>
              <h3 className="font-semibold flex items-center gap-2">
                <CalendarClock className="h-4 w-4" />
                Выдача
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div className="space-y-2">
                  <Label>Дата и время</Label>
                  <Input
                    type="datetime-local"
                    value={scheduledHandoverAt}
                    onChange={(e) => setScheduledHandoverAt(e.target.value)}
                  />
                </div>
                <div className="space-y-2">
                  <Label>Комментарий к выдаче</Label>
                  <Textarea
                    value={handoverNote}
                    onChange={(e) => setHandoverNote(e.target.value)}
                    placeholder="Где встречаемся, что взять, нюансы…"
                    rows={2}
                  />
                </div>
              </div>
              <div className="flex justify-end">
                <Button
                  size="sm"
                  data-form-submit
                  onClick={handleSaveSchedule}
                  disabled={savingSchedule}
                >
                  {savingSchedule ? 'Сохраняем…' : 'Сохранить'}
                </Button>
              </div>
            </div>
          )}

          <Separator />

          {/* Изменение статуса */}
          {!order.orderStatus?.isLast && (
            <div className="space-y-3" onKeyDown={handleFormKeyDown}>
              <h3 className="font-semibold">Изменить статус</h3>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label>Новый статус</Label>
                  <Select
                    value={newStatusId}
                    onValueChange={setNewStatusId}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {statuses.map((status) => (
                        <SelectItem
                          key={status.id}
                          value={status.id.toString()}
                        >
                          <div className="flex items-center gap-2">
                            <div
                              className="w-3 h-3 rounded-full"
                              style={{ backgroundColor: status.hexColor }}
                            />
                            {status.name}
                          </div>
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label>Комментарий</Label>
                  <Textarea
                    value={comment}
                    onChange={(e) => setComment(e.target.value)}
                    placeholder="Дополнительная информация..."
                    rows={2}
                  />
                </div>
              </div>
              <Button
                data-form-submit
                onClick={handleStatusUpdate}
                disabled={updatingStatus || newStatusId === order.orderStatus_id.toString()}
                className="w-full"
              >
                {updatingStatus ? 'Обновление...' : 'Обновить статус'}
              </Button>
            </div>
          )}

          <Separator />

          {/* Вкладки: История / Возвраты */}
          <div>
            {/* Tab bar */}
            <div className="flex gap-0 border-b mb-4">
              <button
                onClick={() => setBottomTab('history')}
                className={`flex items-center gap-1.5 px-3 py-2 text-sm font-medium border-b-2 -mb-px transition-colors ${
                  bottomTab === 'history'
                    ? 'border-primary text-primary'
                    : 'border-transparent text-muted-foreground hover:text-foreground'
                }`}
              >
                <Clock className="h-3.5 w-3.5" />
                История
                <span className="text-xs text-muted-foreground">({history.length})</span>
              </button>
              <button
                onClick={() => setBottomTab('returns')}
                className={`flex items-center gap-1.5 px-3 py-2 text-sm font-medium border-b-2 -mb-px transition-colors ${
                  bottomTab === 'returns'
                    ? 'border-primary text-primary'
                    : 'border-transparent text-muted-foreground hover:text-foreground'
                }`}
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Возвраты
                {returns.length > 0 && (
                  <span className="text-xs text-muted-foreground">({returns.length})</span>
                )}
              </button>
            </div>

            {/* История */}
            {bottomTab === 'history' && (
              <div className="space-y-3">
                {history.map((item, index) => (
                  <div key={item.id} className="flex gap-3">
                    <div className="flex flex-col items-center">
                      <div
                        className="w-3 h-3 rounded-full border-2"
                        style={{
                          backgroundColor: item.orderStatus?.hexColor,
                          borderColor: item.orderStatus?.hexColor,
                        }}
                      />
                      {index < history.length - 1 && (
                        <div className="w-0.5 flex-1 bg-border mt-1" />
                      )}
                    </div>
                    <div className="flex-1 pb-4">
                      <div className="flex items-center gap-2">
                        {item.orderStatus && getStatusBadge(item.orderStatus)}
                        <span className="text-xs text-muted-foreground">
                          {formatDate(item.createdAt)}
                        </span>
                      </div>
                      {item.user && (
                        <div className="text-xs text-muted-foreground mt-1">
                          {item.user.client?.name || item.user.email}
                        </div>
                      )}
                      {item.comment && (
                        <div className="text-sm mt-1">{item.comment}</div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Возвраты */}
            {bottomTab === 'returns' && (
              <div className="space-y-3">
                <div className="flex justify-end">
                  {order.orderStatus?.isLast && (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setShowReturnModal(true)}
                      className="gap-2"
                    >
                      <RotateCcw className="h-3 w-3" />
                      Создать возврат
                    </Button>
                  )}
                </div>

                {returns.length === 0 ? (
                  <div className="text-sm text-muted-foreground py-4 text-center">Возвратов нет</div>
                ) : (
                  returns.map((ret) => (
                    <div key={ret.id} className="border rounded-lg p-3 space-y-2">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <Badge
                            style={{
                              backgroundColor: ret.returnStatus.hexColor,
                              color: getContrastTextColor(ret.returnStatus.hexColor),
                            }}
                          >
                            {ret.returnStatus.name}
                          </Badge>
                          <span className="text-xs text-muted-foreground">
                            {formatDate(ret.createdAt)}
                          </span>
                        </div>
                        {!ret.resolvedAt && (
                          <div className="flex gap-2">
                            <Button
                              size="sm"
                              variant="outline"
                              className="text-green-600 border-green-600 hover:bg-green-50 h-7 px-2 text-xs"
                              onClick={() => handleReturnStatusUpdate(ret.id, 2)}
                            >
                              Принять
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              className="text-red-600 border-red-600 hover:bg-red-50 h-7 px-2 text-xs"
                              onClick={() => handleReturnStatusUpdate(ret.id, 3)}
                            >
                              Отклонить
                            </Button>
                          </div>
                        )}
                      </div>

                      {ret.reason && (
                        <div className="text-sm text-muted-foreground">
                          Причина: {ret.reason}
                        </div>
                      )}

                      <div className="space-y-1 border-t pt-2">
                        {ret.items.map((item) => (
                          <div key={item.id} className="text-xs flex justify-between">
                            <span className="font-mono">{item.article}</span>
                            <span className="text-muted-foreground">{item.quantity} шт.</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  ))
                )}
              </div>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>

    {order && (
      <ReturnModal
        open={showReturnModal}
        onClose={() => setShowReturnModal(false)}
        order={order}
        onSuccess={() => fetchReturns()}
      />
    )}
  </>
  );
}

