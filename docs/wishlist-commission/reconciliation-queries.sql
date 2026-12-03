-- Wishlist commission reconciliation queries.
-- Run after migration + after each settlement cycle. All amounts in NGN.

-- 1. Per-item budget reconciliation: net + commission collected must equal
--    contributed gross for commission-era items, and never exceed the budget.
SELECT
  wi.id,
  wi.name,
  wi.price,
  wi.funding_target,
  wi.commission_amount           AS commission_budget,
  wi.legacy_net_baseline,
  wi.contributed                 AS gross_applied,
  wi.net_allocated,
  wi.commission_collected,
  -- Invariant: gross applied == net + commission + legacy net baseline portion.
  (wi.net_allocated + wi.commission_collected + wi.legacy_net_baseline) AS expected_gross,
  (wi.contributed - (wi.net_allocated + wi.commission_collected + wi.legacy_net_baseline)) AS gross_variance,
  CASE WHEN wi.commission_collected > wi.commission_amount THEN 'OVER_COMM' END AS commission_over_budget,
  CASE WHEN wi.net_allocated > wi.price THEN 'OVER_NET' END AS net_over_price
FROM wishlist_items wi
WHERE wi.pricing_version = 2
ORDER BY gross_variance DESC NULLS LAST, wi.created_at DESC;

-- 2. Payment-level ledger: gross = net + commission for every completed
--    commission-era contribution, and allocations sum to the contribution gross.
SELECT
  wc.id,
  wc.paystack_reference,
  wc.payment_provider,
  wc.amount        AS gross_gift,
  wc.creator_net,
  wc.commission,
  wc.service_fee,
  wc.quoted_processor_fee,
  wc.actual_processor_fee,
  wc.total_charged,
  wc.settlement_flagged,
  (SELECT COALESCE(SUM(gross), 0) FROM wishlist_allocations a WHERE a.contribution_id = wc.id) AS alloc_gross_sum,
  (SELECT COALESCE(SUM(net), 0) FROM wishlist_allocations a WHERE a.contribution_id = wc.id) AS alloc_net_sum,
  (SELECT COALESCE(SUM(commission), 0) FROM wishlist_allocations a WHERE a.contribution_id = wc.id) AS alloc_comm_sum,
  (wc.creator_net + wc.commission) AS expected_creator_net_plus_comm
FROM wishlist_contributions wc
WHERE wc.pricing_version = 2 AND wc.status = 'completed'
  AND (wc.creator_net IS NOT NULL OR wc.commission IS NOT NULL)
ORDER BY wc.settlement_flagged DESC, wc.created_at DESC;

-- 3. Settlement variance: actual commission differs from the quoted split
--    (provider settled a different split than initialized).
SELECT id, paystack_reference, payment_provider, commission AS actual_commission,
       (total_charged - service_fee - quoted_processor_fee - creator_net) AS implied_quoted_commission
FROM wishlist_contributions
WHERE settlement_flagged = true
ORDER BY created_at DESC;

-- 4. Duplicate provider transaction guard: a reference must map to exactly one
--    completed contribution and one set of allocations.
SELECT paystack_reference, COUNT(*) AS completed_rows
FROM wishlist_contributions
WHERE status = 'completed' AND paystack_reference IS NOT NULL
GROUP BY paystack_reference
HAVING COUNT(*) > 1;

-- 5. Campaign isolation: no commission should ever appear on a non-wishlist
--    payment. wishlist_contributions.commission is null/0 for legacy; donations
--    live in the `donation` table and never carry commission by construction.
SELECT COUNT(*) AS wishlist_contribs_with_commission
FROM wishlist_contributions
WHERE commission IS NOT NULL AND commission > 0;

-- 6. Fully-funded legacy items preserved: pricing_version 1, target == price.
SELECT id, name, price, funding_target, contributed, funded_at, pricing_version
FROM wishlist_items
WHERE funded_at IS NOT NULL AND pricing_version = 1
  AND (funding_target IS NULL OR funding_target <> price)
ORDER BY created_at DESC;

-- 7. Aggregate revenue totals for finance reconciliation.
SELECT
  SUM(amount)            AS gross_gifts,
  SUM(creator_net)       AS creator_net_allocated,
  SUM(commission)        AS commission_collected,
  SUM(service_fee)       AS service_fee_collected,
  SUM(quoted_processor_fee) AS quoted_processor_fees,
  SUM(actual_processor_fee)  AS actual_processor_fees,
  COUNT(*)               AS completed_commission_payments,
  COUNT(*) FILTER (WHERE settlement_flagged) AS flagged_settlements
FROM wishlist_contributions
WHERE pricing_version = 2 AND status = 'completed';

-- 8. Reversal reconciliation: reversed net + commission must equal reversed gross.
SELECT
  r.item_id,
  r.reason,
  SUM(r.gross)      AS reversed_gross,
  SUM(r.net)        AS reversed_net,
  SUM(r.commission) AS reversed_commission,
  SUM(r.gross) - (SUM(r.net) + SUM(r.commission)) AS reversal_variance
FROM wishlist_allocation_reversals r
GROUP BY r.item_id, r.reason
ORDER BY reversal_variance DESC NULLS LAST;
