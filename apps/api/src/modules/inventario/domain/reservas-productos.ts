export const ACTIVE_PRODUCT_RESERVATION_PREDICATE =
  "s.status = 'pendiente' AND s.created_at > CURRENT_TIMESTAMP(6) - INTERVAL 24 HOUR AND si.item_type = 'producto'";
