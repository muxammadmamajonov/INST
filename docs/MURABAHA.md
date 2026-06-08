# Murabaha (Islamic finance) — Requirements scope (#251)

> **Status: future-vertical requirements only.** Murabaha is **not implemented**. This scopes what
> would be required *before* exposing it, so the issue stays open as a tracked future feature.
> **[LEGAL_REVIEW] / Shariah-board review required.**

## What Murabaha is
A cost-plus-profit sale, not an interest loan. The financier **buys the asset** and **resells** it
to the customer at a disclosed marked-up price, paid in installments. The markup is **fixed at
contract time** — no `riba` (interest), no late-payment interest/penalty that accrues as profit.

## How it differs from Muddato's current installment model
| | Conventional (current) | Murabaha |
|---|---|---|
| Economic basis | financing / interest-like markup | disclosed cost + profit on a sale |
| Late fee | `late_fee_pct_per_day` accrues (interest-like) | **not permitted as profit** — at most a charity penalty, not income |
| Price | principal + fees over time | single fixed resale price, disclosed upfront |
| Ownership | — | financier must (constructively) own the asset first |

## Requirements before implementing
1. **Shariah governance:** a Shariah board / advisor to certify the contract + flow.
2. **Central Bank compliance:** O'zbekiston Markaziy banki Islamic-finance regulations.
3. **Contract template:** a separate Murabaha contract PDF (distinct from `default_uz.html`) — **[LEGAL_REVIEW]**.
4. **Late-fee handling:** disable interest-like late fees for Murabaha agreements; any penalty must route to charity, not revenue.
5. **Calc:** fixed total resale price; schedule splits that price (no per-day accrual).
6. **Disclosure UI:** show cost, profit, total, and ownership transfer explicitly.

## Recommendation
Defer until there's confirmed demand + a Shariah advisor engaged. Fits the **Muddato OS** vertical
phase (alongside #181 Core Engine generalization — `Agreement.kind` would carry `murabaha`).
