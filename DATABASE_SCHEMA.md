# NearCraft Relational Database Structure (SQLite / PostgreSQL Compatible)

Engine: SQLite (`better-sqlite3`, WAL mode, `PRAGMA foreign_keys = ON`)

## Entity Relationship Summary

1. **`users`**: `id` (PK), `name`, `email` (UNIQUE), `phone` (UNIQUE), `password_hash` (`scrypt`), `role` (`customer|owner|admin`), `status` (`active|suspended`), `saved_address`, `area`, `pincode`, `lat`, `lng`, `consent_terms`, `consent_privacy`, `consent_marketing`, `fraud_score`, `created_at`.
2. **`categories`**: `id` (PK), `slug` (UNIQUE), `name`, `description`, `icon_name`, `commission_rate`, `is_active`, `sort_order`.
3. **`businesses`**: `id` (PK), `owner_id` (FK -> `users.id`), `category_id` (FK -> `categories.id`), `name`, `tagline`, `description`, `phone`, `email`, `address`, `area`, `city`, `pincode`, `lat`, `lng`, `cover_image`, `gallery_json`, `opening_hours`, `is_open`, `supports_delivery`, `supports_booking`, `verification_status` (`pending|verified|rejected|suspended`), `registration_doc`, `subscription_tier` (`starter|growth|spotlight`), `is_featured`, `avg_rating`, `review_count`, `created_at`.
4. **`catalog_items`**: `id` (PK), `business_id` (FK -> `businesses.id`), `item_type` (`product|service`), `name`, `description`, `price`, `original_price`, `unit_or_duration`, `stock_qty`, `is_available`, `image_url`, `created_at`.
5. **`coupons`**: `id` (PK), `business_id` (FK -> `businesses.id`), `code`, `title`, `discount_type` (`percent|flat`), `discount_value`, `min_order_amount`, `max_discount`, `expires_at`, `usage_limit`, `used_count`, `is_active`.
6. **`orders`**: `id` (PK), `order_number` (UNIQUE), `customer_id` (FK -> `users.id`), `business_id` (FK -> `businesses.id`), `order_type` (`product_order|service_booking`), `fulfillment_mode` (`delivery|pickup|onsite`), `scheduled_slot`, `delivery_address`, `delivery_pincode`, `customer_notes`, `subtotal`, `discount_amount`, `coupon_code`, `platform_fee`, `gst_amount`, `total_amount`, `commission_rate`, `commission_amount`, `owner_payout`, `status`, `payment_status`, `created_at`, `updated_at`.
7. **`order_items`**: `id` (PK), `order_id` (FK -> `orders.id`), `item_id` (FK -> `catalog_items.id`), `item_name`, `item_type`, `unit_price`, `quantity`, `line_total`.
8. **`payments`**: `id` (PK), `order_id` (FK -> `orders.id`), `gateway`, `gateway_order_id`, `gateway_payment_id`, `gateway_signature`, `method`, `amount`, `currency`, `status`, `created_at`.
9. **`reviews`**: `id` (PK), `business_id` (FK -> `businesses.id`), `customer_id` (FK -> `users.id`), `order_id` (FK -> `orders.id`), `rating` (1–5), `comment`, `owner_reply`, `owner_replied_at`, `moderation_status`, `created_at`.
10. **`favorites`**: Composite PK (`user_id`, `business_id`).
11. **`messages`**: `id` (PK), `business_id` (FK -> `businesses.id`), `customer_id` (FK -> `users.id`), `sender_id` (FK -> `users.id`), `sender_role`, `body`, `is_read`, `created_at`.
12. **`notifications`**: `id` (PK), `user_id` (FK -> `users.id`), `title`, `body`, `category`, `link_tab`, `is_read`, `created_at`.
13. **`subscriptions`**: `id` (PK), `business_id` (FK -> `businesses.id`), `plan_code`, `monthly_price`, `status`, `started_at`, `renews_at`.
14. **`advertisements`**: `id` (PK), `business_id` (FK -> `businesses.id`), `headline`, `target_area`, `daily_budget`, `impressions`, `clicks`, `status`, `created_at`.
15. **`fraud_alerts`**: `id` (PK), `user_id` (FK -> `users.id`), `business_id` (FK -> `businesses.id`), `signal_type`, `severity`, `description`, `status`, `created_at`.
16. **`platform_settings`**: `key` (PK), `value`.

## Backup Strategy
- WAL mode ensures zero-downtime hot snapshots via `db.backup(targetPath)` triggered from the Admin Governance console (`POST /api/admin/backup`) or scheduled cron (`./backups/nearcraft-backup-<timestamp>.db`).
