'use client';

import { useState, useEffect, useRef } from 'react';
import {
  Client,
  OrderStatus,
  DeliveryMethod,
  CreateOrderItemDTO,
  Order,
} from '@/app/types/orders';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import NumberInput from '@/components/general/NumberInput';
import SearchSelect from '@/components/general/SearchSelect';
import { clientToOption } from './clientToOption';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { handleFormKeyDown } from '@/lib/utils/formKeyboard';

interface OrderEditModalProps {
  open: boolean;
  onClose: () => void;
  orderId: string;
  clients: Client[];
  statuses: OrderStatus[];
}

interface Autopart {
  id: string;
  article: string;
  description: string;
  brand?: { name: string };
  warehouses?: {
    warehouse_id: number;
    quantity: number;
    warehouse: {
      id: number;
      name: string;
    };
  }[];
  prices?: {
    autopart_id: string;
    pricesType_id: number;
    price: number;
    priceType: {
      id: number;
      name: string;
    };
  }[];
}

interface Warehouse {
  id: number;
  name: string;
}

export default function OrderEditModal({
  open,
  onClose,
  orderId,
  clients,
  statuses,
}: OrderEditModalProps) {
  const [orderLoading, setOrderLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [order, setOrder] = useState<Order | null>(null);

  const [clientId, setClientId] = useState('');
  const [statusId, setStatusId] = useState('');
  const [deliveryMethodId, setDeliveryMethodId] = useState('');
  const [notes, setNotes] = useState('');
  const [deliveryAddress, setDeliveryAddress] = useState('');
  const [trackingNumber, setTrackingNumber] = useState('');
  const [discount, setDiscount] = useState(0);

  const [deliveryMethods, setDeliveryMethods] = useState<DeliveryMethod[]>([]);
  const [autoparts, setAutoparts] = useState<Autopart[]>([]);
  const [warehouses, setWarehouses] = useState<Warehouse[]>([]);
  const [items, setItems] = useState<CreateOrderItemDTO[]>([]);

  const [selectedAutopartId, setSelectedAutopartId] = useState('');
  const [selectedWarehouseId, setSelectedWarehouseId] = useState('');
  const [quantity, setQuantity] = useState(1);
  const [price, setPrice] = useState(0);

  const autopartTriggerRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (open && orderId) {
      fetchOrder();
      fetchAutoparts();
      fetchWarehouses();
      fetchDeliveryMethods();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, orderId]);

  const fetchOrder = async () => {
    try {
      setOrderLoading(true);
      const res = await fetch(`/api/orders/${orderId}`);
      if (res.ok) {
        const data: Order = await res.json();
        setOrder(data);
        setClientId(data.client_id);
        setStatusId(data.orderStatus_id.toString());
        setDeliveryMethodId(
          data.deliveryMethod_id ? data.deliveryMethod_id.toString() : 'none'
        );
        setNotes(data.notes || '');
        setDeliveryAddress(data.deliveryAddress || '');
        setTrackingNumber(data.trackingNumber || '');
        setDiscount(data.discount || 0);
        setItems(
          (data.orderItems || []).map((item) => ({
            autopart_id: item.autopart_id || '',
            warehouse_id: item.warehouse_id,
            quantity: item.quantity,
            item_final_price: item.item_final_price,
          }))
        );
      } else {
        toast.error('Ошибка загрузки заказа');
      }
    } catch (error) {
      console.error('Error fetching order:', error);
      toast.error('Ошибка загрузки заказа');
    } finally {
      setOrderLoading(false);
    }
  };

  const fetchAutoparts = async () => {
    try {
      const res = await fetch('/api/autoparts');
      if (res.ok) {
        const data = await res.json();
        setAutoparts(data);
      }
    } catch (error) {
      console.error('Error fetching autoparts:', error);
    }
  };

  const fetchWarehouses = async () => {
    try {
      const res = await fetch('/api/warehouses');
      if (res.ok) {
        const data = await res.json();
        setWarehouses(data);
      }
    } catch (error) {
      console.error('Error fetching warehouses:', error);
    }
  };

  const fetchDeliveryMethods = async (cId?: string) => {
    try {
      const url = cId
        ? `/api/delivery-methods?clientId=${cId}`
        : '/api/delivery-methods';
      const res = await fetch(url);
      if (res.ok) {
        const data = await res.json();
        setDeliveryMethods(data);
      }
    } catch (error) {
      console.error('Error fetching delivery methods:', error);
    }
  };

  const getAutopartDisplay = (autopartId: string): string => {
    // First look in loaded autoparts (covers newly added items)
    const fromAutoparts = autoparts.find((a) => a.id === autopartId);
    if (fromAutoparts) {
      return `${fromAutoparts.article} - ${fromAutoparts.description}`;
    }
    // Fall back to the order's original item data
    if (order?.orderItems) {
      const fromOrder = order.orderItems.find(
        (oi) => oi.autopart_id === autopartId
      );
      if (fromOrder) {
        return `${fromOrder.article} - ${fromOrder.description}`;
      }
    }
    return 'Неизвестная запчасть';
  };

  const getWarehouseDisplay = (warehouseId: number, autopartId: string): string => {
    // Try from loaded warehouses list
    const fromWarehouses = warehouses.find((w) => w.id === warehouseId);
    if (fromWarehouses) return fromWarehouses.name;
    // Fall back to order item data
    if (order?.orderItems) {
      const fromOrder = order.orderItems.find(
        (oi) => oi.autopart_id === autopartId && oi.warehouse_id === warehouseId
      );
      if (fromOrder?.warehouse) return fromOrder.warehouse.name;
    }
    return 'Неизвестный склад';
  };

  const getSelectedAutopartName = () => {
    if (!selectedAutopartId) return null;
    const autopart = autoparts.find((a) => a.id === selectedAutopartId);
    return autopart?.article || null;
  };

  const getAutopartQuantityInWarehouse = (
    autopartId: string,
    warehouseId: number
  ): number => {
    const autopart = autoparts.find((ap) => ap.id === autopartId);
    if (!autopart?.warehouses) return 0;
    const warehouseStock = autopart.warehouses.find(
      (w) => w.warehouse_id === warehouseId
    );
    return warehouseStock?.quantity || 0;
  };

  const searchAutoparts = async (q: string) => {
    const term = q.toLowerCase();
    return autoparts
      .filter(
        (ap) =>
          ap.article.toLowerCase().includes(term) ||
          ap.description.toLowerCase().includes(term)
      )
      .slice(0, 100)
      .map((autopart) => ({
        value: autopart.id,
        label: autopart.article,
        data: autopart,
        content: (
          <div className="text-sm">
            <div className="font-medium">{autopart.article}</div>
            <div className="text-muted-foreground text-xs truncate">
              {autopart.description}
              {autopart.brand && (
                <span className="ml-2 text-primary">
                  • {autopart.brand.name}
                </span>
              )}
            </div>
          </div>
        ),
      }));
  };

  const handleAddItem = () => {
    if (!selectedAutopartId) {
      toast.error('Выберите запчасть');
      return;
    }
    if (!selectedWarehouseId) {
      toast.error('Выберите склад');
      return;
    }
    if (quantity <= 0) {
      toast.error('Укажите количество больше 0');
      return;
    }
    if (price <= 0) {
      toast.error('Укажите цену больше 0');
      return;
    }

    const newItem: CreateOrderItemDTO = {
      autopart_id: selectedAutopartId,
      warehouse_id: parseInt(selectedWarehouseId),
      quantity,
      item_final_price: price,
    };

    setItems([...items, newItem]);
    toast.success('Позиция добавлена');

    setSelectedAutopartId('');
    setQuantity(1);
    setPrice(0);
    // Возврат фокуса на выбор запчасти — для быстрого ввода следующей позиции
    requestAnimationFrame(() => autopartTriggerRef.current?.focus());
  };

  const handleRemoveItem = (index: number) => {
    setItems(items.filter((_, i) => i !== index));
  };

  const handleUpdateItem = (index: number, field: 'quantity' | 'item_final_price', value: number) => {
    setItems(items.map((item, i) => i === index ? { ...item, [field]: value } : item));
  };

  const calculateTotal = () => {
    const subtotal = items.reduce(
      (sum, item) => sum + item.item_final_price * item.quantity,
      0
    );
    return subtotal - discount;
  };

  const handleSubmit = async () => {
    if (!clientId || !statusId || items.length === 0) {
      toast.error('Заполните обязательные поля и добавьте хотя бы одну позицию');
      return;
    }

    try {
      setSaving(true);

      const payload = {
        client_id: clientId,
        orderStatus_id: parseInt(statusId),
        deliveryMethod_id:
          deliveryMethodId && deliveryMethodId !== 'none'
            ? parseInt(deliveryMethodId)
            : null,
        notes,
        deliveryAddress,
        trackingNumber,
        discount,
        items,
      };

      const res = await fetch(`/api/orders/${orderId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      if (res.ok) {
        toast.success('Заказ успешно сохранён');
        onClose();
      } else {
        const error = await res.json();
        toast.error(error.error || 'Ошибка сохранения заказа');
      }
    } catch (error) {
      console.error('Error saving order:', error);
      toast.error('Ошибка сохранения заказа');
    } finally {
      setSaving(false);
    }
  };

  const handleClose = () => {
    setOrder(null);
    setClientId('');
    setStatusId('');
    setDeliveryMethodId('');
    setNotes('');
    setDeliveryAddress('');
    setTrackingNumber('');
    setDiscount(0);
    setItems([]);
    setSelectedAutopartId('');
    setSelectedWarehouseId('');
    setQuantity(1);
    setPrice(0);
    onClose();
  };

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent
        className="max-w-4xl flex flex-col h-[90vh]"
        onKeyDown={handleFormKeyDown}
      >
        <DialogHeader className="flex-shrink-0">
          <DialogTitle>
            Редактировать заказ #{orderId.substring(0, 8)}
          </DialogTitle>
          <DialogDescription>
            Измените информацию о заказе и позиции · Ctrl/⌘+Enter — сохранить
          </DialogDescription>
        </DialogHeader>

        <div className="flex-1 overflow-y-auto -mx-6 px-6">
        {orderLoading ? (
          <div className="flex items-center justify-center py-8">
            Загрузка...
          </div>
        ) : (
          <div className="space-y-6 py-2">
            {/* Основная информация */}
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="edit-client">Клиент *</Label>
                <SearchSelect
                  id="edit-client"
                  autoFocus
                  value={clientId}
                  options={clients.map(clientToOption)}
                  selectedLabel={
                    clients.find((c) => c.id === clientId)?.name ?? order?.client?.name
                  }
                  placeholder="Выберите клиента"
                  searchPlaceholder="Поиск клиента..."
                  emptyText="Клиент не найден"
                  onChange={(value) => {
                    setClientId(value);
                    fetchDeliveryMethods(value);
                  }}
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="edit-status">Статус *</Label>
                <Select value={statusId} onValueChange={setStatusId}>
                  <SelectTrigger id="edit-status">
                    <SelectValue placeholder="Выберите статус" />
                  </SelectTrigger>
                  <SelectContent>
                    {statuses.map((status) => (
                      <SelectItem key={status.id} value={status.id.toString()}>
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
                <Label htmlFor="edit-deliveryMethod">Способ доставки</Label>
                <Select
                  value={deliveryMethodId}
                  onValueChange={setDeliveryMethodId}
                >
                  <SelectTrigger id="edit-deliveryMethod">
                    <SelectValue placeholder="Выберите способ" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">Не выбрано</SelectItem>
                    {deliveryMethods.map((method) => (
                      <SelectItem key={method.id} value={method.id.toString()}>
                        {method.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <Label htmlFor="edit-discount">Скидка</Label>
                <NumberInput
                  id="edit-discount"
                  value={discount}
                  onValueChange={setDiscount}
                  min="0"
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="edit-deliveryAddress">Адрес доставки</Label>
              <Input
                id="edit-deliveryAddress"
                value={deliveryAddress}
                onChange={(e) => setDeliveryAddress(e.target.value)}
                placeholder="Введите адрес доставки"
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="edit-trackingNumber">Трекинг-номер</Label>
              <Input
                id="edit-trackingNumber"
                value={trackingNumber}
                onChange={(e) => setTrackingNumber(e.target.value)}
                placeholder="Введите трекинг-номер"
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="edit-notes">Примечания</Label>
              <Textarea
                id="edit-notes"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Дополнительная информация о заказе"
                rows={3}
              />
            </div>

            {/* Добавление позиций */}
            <div className="border rounded-lg p-4 space-y-4 bg-muted/20">
              <h3 className="font-semibold flex items-center gap-2">
                <Plus className="h-4 w-4" />
                Добавить позицию в заказ
              </h3>

              {/* Запчасть */}
              <div className="space-y-2">
                <Label htmlFor="edit-autopart-select">Запчасть *</Label>
                <SearchSelect<Autopart>
                  id="edit-autopart-select"
                  triggerRef={autopartTriggerRef}
                  value={selectedAutopartId}
                  selectedLabel={getSelectedAutopartName()}
                  loadOptions={searchAutoparts}
                  reloadKey={autoparts.length}
                  minChars={0}
                  placeholder="🔍 Начните вводить артикул..."
                  searchPlaceholder="Поиск по артикулу или описанию..."
                  className={!selectedAutopartId ? 'border-orange-300' : ''}
                  onChange={(value, option) => {
                    setSelectedAutopartId(value);

                    const selectedAutopart = option?.data;
                    const selectedClient = clients.find(
                      (c) => c.id === clientId
                    );

                    if (
                      selectedAutopart &&
                      selectedClient &&
                      selectedClient.priceAccessId &&
                      selectedAutopart.prices
                    ) {
                      const matchingPrice = selectedAutopart.prices.find(
                        (p) => p.pricesType_id === selectedClient.priceAccessId
                      );
                      setPrice(matchingPrice ? matchingPrice.price : 0);
                    } else {
                      setPrice(0);
                    }
                  }}
                />
              </div>

              {/* Склад */}
              <div className="space-y-2">
                <Label htmlFor="edit-warehouse">Склад *</Label>
                <Select
                  value={selectedWarehouseId}
                  onValueChange={setSelectedWarehouseId}
                >
                  <SelectTrigger
                    id="edit-warehouse"
                    className={!selectedWarehouseId ? 'border-orange-300' : ''}
                  >
                    <SelectValue placeholder="Выберите склад" />
                  </SelectTrigger>
                  <SelectContent className="max-h-[300px]">
                    {warehouses.map((warehouse) => {
                      const qty = selectedAutopartId
                        ? getAutopartQuantityInWarehouse(
                            selectedAutopartId,
                            warehouse.id
                          )
                        : null;

                      return (
                        <SelectItem
                          key={warehouse.id}
                          value={warehouse.id.toString()}
                        >
                          <div className="flex items-center justify-between w-full gap-2">
                            <span>{warehouse.name}</span>
                            {qty !== null && (
                              <span
                                className={`text-xs font-medium px-2 py-0.5 rounded ${
                                  qty > 0
                                    ? 'text-green-600 bg-green-50'
                                    : 'text-red-600 bg-red-50'
                                }`}
                              >
                                {qty} шт
                              </span>
                            )}
                          </div>
                        </SelectItem>
                      );
                    })}
                  </SelectContent>
                </Select>
              </div>

              {/* Количество и Цена */}
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="edit-quantity">Кол-во *</Label>
                  <NumberInput
                    id="edit-quantity"
                    value={quantity}
                    integer
                    onValueChange={setQuantity}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && !e.ctrlKey && !e.metaKey) {
                        e.preventDefault();
                        if (!e.repeat) handleAddItem();
                      }
                    }}
                    onBlur={() => {
                      if (quantity <= 0) setQuantity(1);
                    }}
                    min="1"
                    className={quantity <= 0 ? 'border-orange-300' : ''}
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="edit-price">Цена *</Label>
                  <NumberInput
                    id="edit-price"
                    value={price}
                    onValueChange={setPrice}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && !e.ctrlKey && !e.metaKey) {
                        e.preventDefault();
                        if (!e.repeat) handleAddItem();
                      }
                    }}
                    min="0"
                    step="0.01"
                    placeholder="0.00"
                    className={price <= 0 ? 'border-orange-300' : ''}
                  />
                </div>
              </div>

              <Button
                onClick={handleAddItem}
                className="w-full"
                type="button"
                variant={
                  selectedAutopartId &&
                  selectedWarehouseId &&
                  quantity > 0 &&
                  price > 0
                    ? 'default'
                    : 'outline'
                }
              >
                <Plus className="mr-2 h-4 w-4" />
                Добавить позицию
              </Button>
              {(!selectedAutopartId ||
                !selectedWarehouseId ||
                quantity <= 0 ||
                price <= 0) && (
                <p className="text-xs text-muted-foreground text-center">
                  Заполните все поля для добавления позиции
                </p>
              )}
            </div>

            {/* Список позиций */}
            {items.length > 0 && (
              <div className="border rounded-lg p-4 space-y-2">
                <h3 className="font-semibold">
                  Позиции заказа ({items.length})
                </h3>
                <div className="space-y-2">
                  {items.map((item, index) => (
                    <div
                      key={index}
                      className="p-3 border rounded-lg space-y-2"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex-1 min-w-0">
                          <div className="font-medium text-sm truncate">
                            {getAutopartDisplay(item.autopart_id)}
                          </div>
                          <div className="text-xs text-muted-foreground">
                            Склад: {getWarehouseDisplay(item.warehouse_id, item.autopart_id)}
                          </div>
                        </div>
                        <Button
                          variant="ghost"
                          size="icon"
                          aria-label="Удалить позицию"
                          onClick={() => handleRemoveItem(index)}
                          className="shrink-0"
                        >
                          <Trash2 className="h-4 w-4 text-destructive" />
                        </Button>
                      </div>
                      <div className="grid grid-cols-3 gap-2 items-center">
                        <div className="space-y-1">
                          <label className="text-xs text-muted-foreground">Кол-во</label>
                          <NumberInput
                            min="1"
                            value={item.quantity}
                            integer
                            emptyValue={1}
                            onValueChange={(value) => handleUpdateItem(index, 'quantity', value)}
                            className="h-8 text-sm"
                          />
                        </div>
                        <div className="space-y-1">
                          <label className="text-xs text-muted-foreground">Цена</label>
                          <NumberInput
                            min="0"
                            step="0.01"
                            value={item.item_final_price}
                            onValueChange={(value) => handleUpdateItem(index, 'item_final_price', value)}
                            className="h-8 text-sm"
                          />
                        </div>
                        <div className="space-y-1">
                          <label className="text-xs text-muted-foreground">Сумма</label>
                          <div className="h-8 flex items-center font-semibold text-sm">
                            {(item.item_final_price * item.quantity).toFixed(2)}
                          </div>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>

                <div className="pt-4 border-t space-y-1">
                  <div className="flex justify-between text-sm">
                    <span>Подытог:</span>
                    <span>
                      {items
                        .reduce(
                          (sum, item) =>
                            sum + item.item_final_price * item.quantity,
                          0
                        )
                        .toFixed(2)}
                    </span>
                  </div>
                  {discount > 0 && (
                    <div className="flex justify-between text-sm text-green-600">
                      <span>Скидка:</span>
                      <span>-{discount.toFixed(2)}</span>
                    </div>
                  )}
                  <div className="flex justify-between text-lg font-bold">
                    <span>Итого:</span>
                    <span>{calculateTotal().toFixed(2)}</span>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
        </div>

        <DialogFooter className="flex-shrink-0 border-t pt-4">
          <Button variant="outline" onClick={handleClose} disabled={saving}>
            Отмена
          </Button>
          <Button
            data-form-submit
            onClick={handleSubmit}
            disabled={saving || orderLoading}
          >
            {saving ? 'Сохранение...' : 'Сохранить изменения'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
