import { supabase } from '../lib/supabase';
import { calculateSplitAmounts } from '../lib/upi';
import { calculateOrderCommission } from '../lib/commission';
import { buildGoogleMapsUrl } from '../utils/locationUtils';

export async function createSplitOrder({
  user,
  items = [],
  rentalDays = 1,
  deliveryFee = 0,
  deliveryDate = '',
  deliverySlot = '',
  deliveryAddress,
  upfrontPaymentMethod,
  upfrontUtr = '',
  upiVpa = ''
}) {
  if (!user?.id) {
    throw new Error('Please sign in to complete your booking.');
  }
  if (!Array.isArray(items) || items.length === 0) {
    throw new Error('Your cart is empty.');
  }
  if (!deliveryAddress?.formatted_address) {
    throw new Error('Please select a delivery address first.');
  }

  const days = Math.max(1, Math.round(Number(rentalDays) || 1));
  const itemsTotal = items.reduce((sum, item) => {
    const unit = Number(item.unit_price ?? item.discount_price ?? item.price ?? 0);
    const qty = Math.max(1, Number(item.qty || item.quantity || 1));
    const itemDays = Math.max(1, Number(item.rentalDays || days));
    return sum + unit * qty * itemDays;
  }, 0);
  const fee = Math.max(0, Math.round(Number(deliveryFee) || 0));
  const { total, upfront, balance } = calculateSplitAmounts(itemsTotal + fee);
  const { commissionRate, commissionAmount, ownerPayoutAmount } = calculateOrderCommission(total);

  const isCod = upfrontPaymentMethod === 'COD';
  const start = deliveryDate ? new Date(deliveryDate) : new Date();
  const end = new Date(start.getTime() + days * 86400000);

  const primaryStoreId = items[0]?.store_id || null;
  const primaryOwnerId = items[0]?.owner_id || null;
  const lat = deliveryAddress.latitude ?? null;
  const lng = deliveryAddress.longitude ?? null;
  const mapsUrl = lat != null && lng != null ? buildGoogleMapsUrl(lat, lng) : null;

  const { data: order, error } = await supabase
    .from('orders')
    .insert({
      user_id: user.id,
      owner_id: primaryOwnerId,
      customer_name:
        user.user_metadata?.full_name ||
        user.user_metadata?.name ||
        user.email?.split('@')[0] ||
        'Rentables Customer',
      customer_email: user.email || '',
      store_id: primaryStoreId,
      items: items.map((item) => ({
        id: item.id,
        title: item.title,
        owner_id: item.owner_id || null,
        qty: Math.max(1, Number(item.qty || item.quantity || 1)),
        rental_days: Math.max(1, Number(item.rentalDays || days)),
        unit_price: Number(item.unit_price ?? item.discount_price ?? item.price ?? 0),
        security_deposit: Number(item.security_deposit || 0),
        store_name: item.store_name || 'Verified Owner',
        image: item.image || item.image_url || item.images?.[0] || ''
      })),
      total_amount: total,
      upfront_amount: upfront,
      balance_amount: balance,
      commission_rate: commissionRate,
      commission_amount: commissionAmount,
      owner_payout_amount: ownerPayoutAmount,
      owner_payout_status: 'pending',
      rental_days: days,
      rental_start_date: start.toISOString(),
      rental_end_date: end.toISOString(),
      rental_status: 'booked',
      delivery_date: deliveryDate || start.toISOString().slice(0, 10),
      delivery_slot: deliverySlot || 'Morning 9 AM – 1 PM',
      upi_vpa: isCod ? null : String(upiVpa || '').trim() || null,
      upfront_payment_method: upfrontPaymentMethod,
      upfront_payment_status: isCod ? 'cod_due_at_delivery' : 'pending_verification',
      upfront_utr: isCod ? null : String(upfrontUtr || '').trim(),
      balance_payment_status: 'unpaid',
      delivery_address: deliveryAddress,
      delivery_latitude: lat,
      delivery_longitude: lng,
      delivery_maps_url: mapsUrl,
      status: isCod ? 'CONFIRMED_COD_50' : 'CONFIRMED_UPI_50'
    })
    .select('*')
    .single();

  if (error) {
    throw new Error(error.message || 'Unable to create booking order.');
  }

  try {
    await supabase.from('order_items').insert(
      items.map((item) => {
        const unit = Number(item.unit_price ?? item.discount_price ?? item.price ?? 0);
        const qty = Math.max(1, Number(item.qty || item.quantity || 1));
        const itemDays = Math.max(1, Number(item.rentalDays || days));
        const lineCommission = calculateOrderCommission(unit * qty * itemDays);
        return {
          order_id: order.id,
          gear_listing_id: item.source === 'gear_listings' ? item.id : null,
          product_id: item.source === 'gear_listings' ? null : item.id,
          owner_id: item.owner_id || null,
          title: item.title,
          qty,
          rental_days: itemDays,
          unit_price: unit,
          security_deposit: Number(item.security_deposit || 0),
          commission_rate: lineCommission.commissionRate,
          commission_amount: lineCommission.commissionAmount,
          owner_payout_amount: lineCommission.ownerPayoutAmount,
          image_url: item.image || item.image_url || item.images?.[0] || ''
        };
      })
    );
  } catch {
    // Non-fatal if order_items migration is pending
  }

  try {
    await supabase.from('payment_logs').insert({
      order_id: order.id,
      user_id: user.id,
      milestone: 'upfront_50',
      method: upfrontPaymentMethod,
      amount: upfront,
      utr: isCod ? null : String(upfrontUtr || '').trim(),
      status: isCod ? 'cod_due_at_delivery' : 'pending_verification'
    });
  } catch {
    // Non-fatal if payment_logs is optional
  }

  return order;
}

export async function fetchOrderById(orderId) {
  if (!orderId) return null;
  const { data, error } = await supabase
    .from('orders')
    .select('*')
    .eq('id', orderId)
    .maybeSingle();

  if (error) {
    throw new Error(error.message || 'Unable to load order.');
  }
  return data || null;
}

export async function fetchMyOrders(userId) {
  if (!userId) return [];
  const { data, error } = await supabase
    .from('orders')
    .select('*')
    .eq('user_id', userId)
    .order('created_at', { ascending: false });

  if (error) {
    throw new Error(error.message || 'Unable to load your rental orders.');
  }
  return Array.isArray(data) ? data : [];
}

export async function fetchOwnerOrders(ownerId) {
  if (!ownerId) return [];
  const { data, error } = await supabase
    .from('orders')
    .select('*')
    .eq('owner_id', ownerId)
    .order('created_at', { ascending: false });

  if (error) {
    throw new Error(error.message || 'Unable to load owner rental earnings.');
  }
  return Array.isArray(data) ? data : [];
}

export async function submitFinalBalancePayment(orderId, { userId, method, utr = '', amount }) {
  const isCodPickup = method === 'COD_PICKUP';
  const nextStatus = isCodPickup ? 'cod_due_at_pickup' : 'pending_verification';

  const { data, error } = await supabase
    .from('orders')
    .update({
      balance_payment_method: method,
      balance_utr: isCodPickup ? null : String(utr || '').trim(),
      balance_payment_status: nextStatus
    })
    .eq('id', orderId)
    .select('*')
    .single();

  if (error) {
    throw new Error(error.message || 'Unable to submit remaining 50% payment.');
  }

  try {
    await supabase.from('payment_logs').insert({
      order_id: orderId,
      user_id: userId || null,
      milestone: 'balance_50',
      method,
      amount: Number(amount || 0),
      utr: isCodPickup ? null : String(utr || '').trim(),
      status: nextStatus
    });
  } catch {
    // Non-fatal
  }

  return data;
}

export async function fetchAdminOrders() {
  const { data, error } = await supabase
    .from('orders')
    .select('*')
    .order('created_at', { ascending: false });

  if (error) {
    throw new Error(error.message || 'Unable to load orders.');
  }
  return Array.isArray(data) ? data : [];
}

export async function adminUpdateOrderPayment(orderId, patch) {
  const { data, error } = await supabase
    .from('orders')
    .update(patch)
    .eq('id', orderId)
    .select('*')
    .single();

  if (error) {
    throw new Error(error.message || 'Unable to update order payment status.');
  }
  return data;
}

export function subscribeToOrders(onChange) {
  const channel = supabase
    .channel(`orders-split-${Date.now()}`)
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'orders' },
      () => {
        if (typeof onChange === 'function') onChange();
      }
    )
    .subscribe();

  return () => {
    supabase.removeChannel(channel);
  };
}
