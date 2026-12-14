# Remaining Non-Blocking / Future Roadmap Items

1. **Full Rich Proof Capture (`StopDeliveryModal.tsx` — Roadmap Phase 5):** Currently supports text `deliveryProof` reference; browser GPS coordinate capture, customer signature pad, and photo upload are future feature enhancements.
2. **`OrderItemSchema.costPrice` Persistence (`src/models/Order.ts`):** `OrderItemSchema` does not declare a `costPrice` field, so Mongoose falls back to `unitPrice * 0.7` unless `costPrice` is added to `OrderItemSchema` (or batch-cost lookup is wired).
3. **Future Feature Phases (Explicitly Out of Scope Here):** Area-wise Order Planning (Phase 6) and Delivery Man PWA (Phase 7).
