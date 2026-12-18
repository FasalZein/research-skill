# Research: Managed Postgres for a small product (Neon, Supabase, Railway, Fly.io Managed Postgres, Render)

All prices were read on 2026-12-18 from the vendors' own pages. A page's own "updated" date is given where it shows one. Saved page copies are in report.md.evidence/ next to this file.

## TL;DR

For the brief's workload (10 GB, always-on, about 1 vCPU and 2 GB RAM, 50 GB egress, daily backups kept 7 days), **Supabase Pro with Small compute is the cheapest option that meets every requirement as written: about $30.25 a month** (64). Small runs on shared CPU (18, 19). Supabase is also the only vendor of the five with a Postgres region in India (Mumbai) (22). All five have Singapore (13, 22, 33, 42, 50).

The other monthly totals:
- **Railway Pro:** $26 to $44, depending on how much CPU the database actually uses. Daily backups are kept 6 days, not 7 (66, 29).
- **Neon Launch:** $43 at 0.5 CU (2 GB RAM) or $82 at 1 CU (4 GB RAM) (63).
- **Render Pro:** $72 (68).
- **Fly.io MPG Starter:** $76 to $77. This price includes a high-availability standby (67).

Other vendors win in these cases:
- **Neon** wins when the database idles (it scales to zero) or you need branch-per-PR workflows (4, 12).
- **Railway** can be cheapest when CPU use is low, if a 6-day daily-backup window is acceptable.
- **Fly.io** wins when you want HA and point-in-time restore in a flat price and your app already runs on Fly.

Pricing changed in the last 12 months at every vendor. The largest change was Render's new flat workspace plans of 2026-04-23 (51). Fly.io and Railway each added a $5-a-month free allowance in Nov and Dec 2026 (43, 34).

## 1. Free tiers (read 2026-12-18)

| Vendor | Storage | Compute | Projects | What pauses or sleeps |
|---|---|---|---|---|
| Neon Free | 1 GB per project (2) | 100 CU-hours per project per month, sizes up to 2 CU (1) | 100 (1) | Compute scales to zero after 5 min idle (4). No card needed (1) |
| Supabase Free | 500 MB database (15) | Shared CPU, 500 MB RAM (15) | 2 active (14) | Project paused after 1 week of inactivity (14). No automatic backups (15) |
| Railway Free | 0.5 GB volume (23) | $5 of usage credit each month; up to 1 vCPU / 0.5 GB RAM per service (23) | 1 project, up to 3 services (23) | Services and databases sleep after 5 to 10 min without outbound traffic (23). Conflict on whether databases are included: see (24) |
| Fly.io Free | Developer MPG cluster: 1 GB, grows to 5 GB (36) | $5 of usage each month, card required; one $4 Developer cluster (shared-cpu-1x, 256 MB) paid from it (35, 36) | 1 Developer cluster per Free org (36) | Developer cluster pauses when no client is connected and wakes in 15 to 25 s (36) |
| Render Free | 1 GB (45) | 256 MB RAM, 100 connections (45) | 1 free Postgres per workspace (45) | Database expires 30 days after creation and is deleted after a 14-day grace period. No backups and no pooling (45) |

## 2. Cheapest paid plan of each

| Vendor | Cheapest paid plan | What it includes |
|---|---|---|
| Neon | Launch, usage-based with no monthly minimum (5) | $0.106 per CU-hour (5), $0.35 per GB-month (6), 500 GB egress per project then $0.09/GB (7), up to 16 CU, history (PITR) up to 7 days (9), scheduled backups at $0.09/GB-month (8), 10 branches per project (12) |
| Supabase | Pro, $25/month (16) | $10/month of compute credit, which covers one Micro (1 GB) instance (16). Also 8 GB disk, 250 GB egress, and daily backups kept 7 days (17). Never pauses (14) |
| Railway | Hobby, $5/month including $5 of usage (25) | Always-on services. Volume storage is capped at 5 GB (26), so the 10 GB workload needs Pro: $20/month including $20 of usage (25) |
| Fly.io | Developer org plan at $0 plus usage (41). The cheapest MPG plan is Developer at $4 (36). The cheapest MPG plan with PgBouncer and PITR is Basic at $38 (shared-2x, 1 GB) (38) | Developer: 2 nodes, 20 connections, 1-day backup, auto-pause (36). Basic and up: PgBouncer, point-in-time restore, and backups kept 10 days (38, 39) |
| Render | Postgres "Less than 1 CPU" at $6/month (0.1 CPU, 256 MB) on the $0 Hobby workspace (46) | 3-day PITR on Hobby (49). Expandable storage at $0.30/GB (47). Pro workspace is $25 flat with a 7-day PITR window (48, 49) |

## 3. Monthly cost of the workload

Workload: 10 GB storage, one always-on database with about 1 vCPU and 2 GB RAM, 50 GB egress, daily backups kept 7 days. Month = 730 h where the vendor prices by the hour. Arithmetic is in the cited own: findings.

| Vendor and configuration | Monthly total | Meets the brief as written? |
|---|---|---|
| Supabase Pro + Small (shared CPU, 2 GB) | **$30.25** (64) | Yes. CPU is shared, not a dedicated vCPU (19). Dedicated 2 vCPU (Large) costs $125.25 (65) |
| Railway Pro, 1 vCPU / 2 GB | **$44.45** if the CPU is fully used; **$26.45** at 10% CPU (66) | Daily backups are kept 6 days, one short of 7 (29). PITR (about 4 weeks) is a substitute (31) |
| Neon Launch, 0.5 CU (2 GB RAM, 0.5 vCPU), always on | **$43.36** (63) | RAM matches. CPU is 0.5 vCPU, because Neon ties 4 GB RAM to each CU (11) |
| Neon Launch, 1 CU (4 GB RAM, 1 vCPU), always on | **$82.05** (63) | CPU matches. RAM is double the brief |
| Render Pro workspace + Postgres 1 CPU / 2 GB | **$71.75** (68) | 7-day PITR plus logical backups kept 7 days (49). On the Hobby workspace the total is $49.75, but PITR keeps only 3 days |
| Fly.io MPG Starter (shared-2x, 2 GB, HA) | **$75.80** with US/EU egress; **$76.80** with Singapore egress (67) | Yes. Backups are kept 10 days (39). CPU is shared (37) |

## 4. Limits that bite

| Vendor | Connections and pooling | Point-in-time recovery | Branching | India / Singapore region |
|---|---|---|---|---|
| Neon | Built-in PgBouncer accepts up to 10,000 connections (10). Direct max_connections: 225 at 0.5 CU, 450 at 1 CU (11) | History window up to 7 days on Launch, at $0.20 per GB-month of changes (9) | Copy-on-write branches. 10 per project included, extra at $0.002 per branch-hour (12) | Singapore yes. No India region in the AWS list. Azure regions are deprecated (13) |
| Supabase | Small: 90 direct connections, 400 pooler clients (18) | Add-on at $100/month per 7 days of retention. Turning it on stops the daily backups (20) | Pro and up, $0.01344 per branch-hour (21) | Mumbai (ap-south-1) and Singapore (ap-southeast-1) (22) |
| Railway | No pooler by default. PgBouncer can be added in front of Postgres (32) | Optional pgBackRest PITR with about a 4-week window, billed as egress plus storage (31) | No data branching. Environments copy configuration, not data (69) | Singapore yes. No India region (33) |
| Fly.io MPG | PgBouncer on Basic and up. Developer plan: 20 direct connections, no pooler (36, 38) | Basic and up only (38) | No branching. fly mpg fork copies a cluster into a new, separately billed cluster (70) | Singapore (sin) hosts MPG. Mumbai (bom) does not (42) |
| Render | 100 connections on the 1 CPU / 2 GB plan (47). Pooling is listed for paid plans (52) and absent on Free (45) | 3 days on Hobby, 7 days on Pro and up (49) | No data branching. Preview environments get empty copies of datastores (71) | Singapore yes. No India region (50) |

## 5. Pricing changes announced in the last 12 months (2025-12-18 to 2026-12-18)

- **Neon:**
  - 2025-12-19: Free plan raised to 100 projects (53).
  - 2026-05-01: snapshot and backup storage billing started, at $0.09/GB-month (54).
  - 2026-10-02: Free storage raised from 0.5 GB to 1 GB per project (55).
  - 2026-12-01: paid egress above 500 GB cut from $0.10 to $0.09 per GB (56).
- **Supabase:**
  - 2026-05-01 to 2026-06-30: taxes (VAT, GST, sales tax) added to invoices (58).
  - 2026-09-25: usage-based pricing announced for logs ingest, with a grace period through early 2027 (57).
  - No change to compute or plan prices appears in the changelog that was fetched (72).
- **Railway:**
  - 2026-12-04: Free plan monthly credit raised from $1 to $5 (34).
- **Fly.io:**
  - February 2026: inter-region private network traffic for MPG became billable (44).
  - 2026-11-23: new Free plan with $5 of usage each month, which covers a $4 Developer MPG cluster (43, 36).
- **Render:**
  - 2026-04-23: flat workspace plans replaced per-seat plans: Pro at $25 instead of $19 per member, and Scale at $499. Bandwidth overage is now billed per GB at $0.15. Legacy workspaces moved over automatically on 2026-08-01. Compute prices did not change (51).

## 6. Pick and when another vendor wins

**Pick: Supabase Pro with Small compute, at about $30/month (64).** It is the lowest total that meets the requirements as written:
- Daily backups are kept exactly 7 days (17).
- The project never pauses (14).
- 50 GB of egress fits inside the included 250 GB (17).
- It has the only India region of the five, plus Singapore (22).

Know its limits before you choose it:
- The CPU is shared (19). Dedicated CPU starts at the 2 vCPU Large size, about $125/month in total (65).
- PITR costs an extra $100/month (20).

**Where another vendor wins:**
- **Neon:** the database is idle for long stretches, you want a branch for each pull request, or you want many free projects for prototypes. Scale-to-zero and copy-on-write branching cut the bill (1, 4, 12, 63).
- **Railway:** the database uses little CPU and runs next to your app on the same bill. Usage billing can bring the total to about $26 (66), but daily backups are kept only 6 days (29).
- **Fly.io MPG:** your app already runs on Fly and you want a two-node HA cluster, PgBouncer, PITR and 10-day backups in one flat price (37, 38, 39). Note that Fly MPG has no Mumbai region (42).
- **Render:** you want a fixed bill with 7-day PITR included and no add-on (49, 68).

### Eligibility per requirement

| Requirement | Neon | Supabase | Railway | Fly MPG | Render |
|---|---|---|---|---|---|
| Always-on | Yes, scale to zero can be disabled on Launch (4) | Yes, Pro never pauses (14) | Yes on Hobby and Pro (23) | Yes, Basic and up. Developer auto-pauses (36) | Yes, paid plans |
| About 1 vCPU / 2 GB | 0.5 CU = 2 GB, or 1 CU = 4 GB (11) | Small: shared CPU, 2 GB (18) | Set by usage: 1 vCPU and 2 GB metered (27) | Starter: shared-2x, 2 GB (37) | 1 CPU / 2 GB (47) |
| Daily backups kept 7 days | Yes: scheduled daily snapshots at $0.09/GB-month (8), with retention you can set up to 35 days (73) | Yes (17) | Kept 6 days (29) | Kept 10 days (39) | Substitute: 7-day PITR on Pro, logical exports kept 7 days (49) |
| India or Singapore | Singapore (13) | Both (22) | Singapore (33) | Singapore (42) | Singapore (50) |

## Key Findings

1. Neon Free includes 100 projects with 100 CU-hours of compute per project each month, sizes up to 2 CU, and no card is required (pricing page "Last updated on December 14, 2026"). [Neon Pricing](https://neon.com/pricing) quote: "100 CU-hrs monthly per project"
2. Neon Free storage is 1 GB per project. [Neon Pricing](https://neon.com/pricing) quote: "1 GB of storage per project"
3. Neon Free egress is 5 GB per project. [Neon Pricing](https://neon.com/pricing) quote: "5 GB of egress per project"
4. Neon computes scale to zero after 5 minutes on Free. On Launch this can be disabled. On Scale it is configurable, including always on. [Neon plans - Neon Docs](https://neon.com/docs/introduction/plans) quote: "| Scale to zero | After 5 min | After 5 min, can be disabled | Configurable (1 minute to 1 week, or always on) |"
5. Neon Launch compute costs $0.106 per CU-hour, with no monthly minimum. [Neon Pricing](https://neon.com/pricing) quote: "$0.106 per CU-hour"
6. Neon storage on Launch costs $0.35 per GB-month. [Neon Pricing](https://neon.com/pricing) quote: "$0.35 per GB-month"
7. Neon paid plans include 500 GB of egress per project, then $0.09/GB. [Neon Pricing](https://neon.com/pricing) quote: "500 GB per project includedthen $0.09/GB"
8. Neon scheduled backups are snapshots billed at $0.09/GB-month: the first snapshot in a schedule is billed in full, later ones as deltas. [Neon plans - Neon Docs](https://neon.com/docs/introduction/plans) quote: "Scheduled snapshots are charged as full snapshots for the first snapshot in a schedule, then as incremental (delta) storage for subsequent snapshots in that schedule."
9. Neon instant-restore history (PITR) runs up to 7 days on Launch, billed on the volume of changes. [Neon Pricing](https://neon.com/pricing) quote: "$0.20 per GB-month based on volume of data changes during your selected history window"
10. The Neon pooler (PgBouncer, transaction mode) accepts up to 10,000 connections. [Connection pooling - Neon Docs](https://neon.com/docs/connect/connection-pooling) quote: "The pooler accepts up to 10,000 connections."
11. Neon direct max_connections is 225 at 0.5 CU (2 GB RAM) and 450 at 1 CU (4 GB RAM). So 1 CU is tied to 4 GB RAM. [Connection pooling - Neon Docs](https://neon.com/docs/connect/connection-pooling) quote: "| 0.50 | 2 GB | 225 |"
12. Neon Free and Launch include 10 branches per project. Extra branches on paid plans cost $0.002 per branch-hour. [Neon plans - Neon Docs](https://neon.com/docs/introduction/plans) quote: "Example: The Launch plan includes 10 branches/project. You create 2 extra branches for 5 hours each → 10 extra branch-hours × $0.002/hour = ~$0.02 total."
13. Neon has an AWS Singapore region. The AWS list has no India region, and Azure regions are deprecated (regions page "Last updated on Nov 21, 2026"). [Regions - Neon Docs](https://neon.com/docs/introduction/regions) quote: "AWS Asia Pacific (Singapore): `aws-ap-southeast-1`"
14. Supabase Free projects pause after 1 week of inactivity, and an account can have 2 active free projects. Pro and above never pause. [Pricing & Fees | Supabase](https://supabase.com/pricing) quote: "Free projects are paused after 1 week of inactivity."
15. Supabase Free includes a 500 MB database on shared CPU with 500 MB RAM and 5 GB egress. Free projects get no automatic backups. [Database Backups | Supabase Docs](https://supabase.com/docs/guides/platform/backups) quote: "We recommend that free tier plan projects regularly export their data using the Supabase CLI `db dump` command and maintain off-site backups."
16. Supabase Pro costs $25/month and includes $10/month of compute credit. [Pricing & Fees | Supabase](https://supabase.com/pricing) quote: "Paid plans include $10/mo in compute credits, enough to cover one Micro instance."
17. Supabase Pro includes 8 GB of disk ($0.125/GB after that), 250 GB of egress ($0.09/GB after that), and daily backups kept 7 days. The backup docs (updated Nov 12, 2026) say the same. [Database Backups | Supabase Docs](https://supabase.com/docs/guides/platform/backups) quote: "Pro Plan projects can access the last 7 days of daily backups."
18. Supabase Small compute costs $0.0206/hour (about $15/month) for shared CPU and 2 GB RAM. It allows 90 direct connections and 400 pooler clients. [Pricing & Fees | Supabase](https://supabase.com/pricing) quote: "| Small | $15 | Shared compute | 2 GB | 90 | 400 |"
19. Supabase sizes up to Medium use shared CPU. Dedicated CPU starts at Large (2 vCPU, 8 GB, $110). [Compute and Disk | Supabase Docs](https://supabase.com/docs/guides/platform/compute-and-disk) quote: "Compute sizes up to `Medium` run on shared CPU, while `Large` and above run on dedicated vCPUs."
20. Supabase PITR costs about $100/month per 7 days of retention. Turning it on stops the daily backups. [Database Backups | Supabase Docs](https://supabase.com/docs/guides/platform/backups) quote: "If you enable PITR, we will no longer take Daily Backups."
21. Supabase branching is available on Pro and up at $0.01344 per branch-hour. [Pricing & Fees | Supabase](https://supabase.com/pricing) quote: "$0.01344 per branch, per hour"
22. Supabase offers Mumbai (ap-south-1) and Singapore (ap-southeast-1) (regions page updated Nov 22, 2026). [Available regions | Supabase Docs](https://supabase.com/docs/guides/platform/regions) quote: "South Asia (Mumbai)`ap-south-1`"
23. Railway Free is $0 with $5 of usage each month: 1 project, up to 3 services, up to 1 vCPU and 0.5 GB RAM per service, and a 0.5 GB volume. Databases sleep after 5 to 10 minutes without outbound traffic. Hobby and above are always on. [Free Plan | Railway Docs](https://docs.railway.com/pricing/free-plan) quote: "Databases sleep the same way, wake on the next connection, and keep their data."
24. Conflict: the Railway pricing comparison table shows "No" for Free in its "Managed databases" row. The Free plan docs and the pricing FAQ say one-click Postgres is included as a single-node database. [Free Plan | Railway Docs](https://docs.railway.com/pricing/free-plan) quote: "Yes. Postgres, Redis, MySQL, and MongoDB deploy in one click on the Free plan as single-node databases with a 0.5 GB volume."
25. Railway Hobby costs $5/month and includes $5 of usage. Pro costs $20/month and includes $20 of usage. Usage above the included amount is billed. [Pricing Plans | Railway Docs](https://docs.railway.com/reference/pricing/plans) quote: "The Hobby Plan is $5 a month, and it includes a resource usage credit of $5."
26. Railway Hobby caps volume storage at 5 GB. Pro allows up to 1 TB. [Pricing | Railway](https://railway.com/pricing) quote: "Up to 5 GB storage"
27. Railway bills $20 per vCPU-month and $10 per GB of RAM per month, metered by the minute on actual use. [Pricing Plans | Railway Docs](https://docs.railway.com/reference/pricing/plans) quote: "$20 / vCPU / month ($0.000463 / vCPU / minute)"
28. Railway bills volumes at $0.15/GB-month and egress at $0.05/GB. [Pricing Plans | Railway Docs](https://docs.railway.com/reference/pricing/plans) quote: "$0.15 / GB / month ($0.000003472222222 / GB / minute)"
29. Railway's daily backup schedule keeps each backup 6 days. Weekly backups are kept 27 days and monthly backups 89 days. [Backups | Railway Docs](https://docs.railway.com/reference/backups) quote: "Backed up every 24 hours, kept for 6 days"
30. Railway backups are incremental and billed at the volume rate. [Backups | Railway Docs](https://docs.railway.com/reference/backups) quote: "Backups follow the same pricing as Volumes."
31. Railway PITR uses pgBackRest and gives a restore window of about 4 weeks. It is billed through the egress and storage meters, with no separate fee. [Point-in-time recovery | Railway Docs](https://docs.railway.com/volumes/point-in-time-recovery) quote: "The last 4 full backups are retained, giving you a restore window of roughly 4 weeks."
32. On Railway, PgBouncer is an added pooler in front of Postgres. It defaults to transaction mode with 20 server connections per instance. [Add connection pooling to PostgreSQL | Railway Docs](https://docs.railway.com/databases/postgresql-pgbouncer) quote: "Railway can add PgBouncer as a connection pooler in front of your PostgreSQL service."
33. Railway regions are California, Virginia, Amsterdam and Singapore. There is no India region. [Regions | Railway Docs](https://docs.railway.com/reference/deployment-regions) quote: "| Southeast Asia Metal | Singapore | `asia-southeast1-eqsg3a` |"
34. On 2026-12-04, Railway raised its Free plan from $1 to $5 of monthly usage. [Changelog #0319 | Railway](https://railway.com/changelog/2026-12-04-free-plan-5-dollars) quote: "Railway's Free plan now includes $5 of usage every month, up from $1, with no credit card required."
35. Fly.io Free gives $5 of usage each month once a card is added. Without a card you get $1 of welcome credit. [Pricing · Fly.io](https://fly.io/pricing/) quote: "Not to start: you get $1 of welcome credit without one. The Free plan's $5 every month starts once you add a card, and one card can put one organization on Free."
36. The Fly.io MPG Developer plan costs $4 for 30 days. It runs two shared-cpu-1x 256 MB nodes, allows up to 20 direct connections, and has no PgBouncer. Storage starts at 1 GB and grows to 5 GB. One backup a day is kept for 1 day. The cluster auto-pauses with no clients and wakes in 15 to 25 s. A Free org can have one. [Managed Postgres Developer plan - Fly.io](https://docs.fly.io/postgres/developer-plan) quote: "A Developer plan cluster stays awake while any client holds a connection open."
37. Fly.io MPG Starter costs $72/month for shared-2x and 2 GB, and storage costs $0.28/GB for a 30-day month. Conflict: the pricing page bills storage "your databases use", while the MPG docs bill "provisioned" GB. [Managed Postgres · Fly Docs](https://fly.io/docs/mpg/) quote: "Database storage is priced at $0.28 per provisioned GB for a 30-day month."
38. Fly.io MPG Basic ($38) and above add PgBouncer and point-in-time restore. Conflict: the older MPG docs page (dated 2025-07-10) says every plan includes pooling, which predates the Developer plan. [Pricing · Fly.io](https://fly.io/pricing/) quote: "Every plan includes high availability and automated backups. Basic and up add connection pooling and point-in-time restore. Developer includes its storage, up to 5GB, and pauses when no client is connected."
39. Fly.io MPG keeps backups 10 days on Basic and up, and 1 day on Developer. [Managed Postgres Developer plan - Fly.io](https://docs.fly.io/postgres/developer-plan) quote: "| Backups | One full backup a day, kept for 1 day | Kept for 10 days |"
40. Fly.io egress costs $0.02/GB in North America and Europe, $0.04/GB in Asia Pacific, and $0.12/GB in India and Africa. [Pricing · Fly.io](https://fly.io/pricing/) quote: "| Egress, Asia Pacific, Oceania and South America | $0.04 / GB |"
41. The Fly.io Developer org plan costs $0/month plus usage, with no minimum spend. [Pricing · Fly.io](https://fly.io/pricing/) quote: "For shipping real apps, billed only for what you use."
42. Fly.io MPG can run in Singapore (sin) but not in Mumbai (bom), where only Machines run. [Regions · Fly Docs](https://fly.io/docs/reference/regions/) quote: "| bom | Mumbai, India | ✓ |  |"
43. Fly.io launched a Free plan with $5 of monthly usage on 2026-11-23. [Introducing the Free plan · Fly.io Changelog](https://fly.io/changelog/introducing-the-free-plan/) quote: "Fly.io now has a Free plan, with $5 of usage every month."
44. From February 2026, Fly.io MPG inter-region private network traffic is billed at the Machines rate. [Managed Postgres · Fly Docs](https://fly.io/docs/mpg/) quote: "Starting February 2026, inter-region private network usage will be charged at the same rate as Machines."
45. Render Free Postgres has 256 MB RAM, 100 connections and 1 GB of fixed storage. Only one is allowed per workspace. It expires 30 days after creation and is deleted after a 14-day grace period. It has no backups and no managed pooling. [Deploy for Free – Render Docs](https://render.com/docs/free) quote: "Free Render Postgres databases expire 30 days after creation."
46. Render's cheapest paid Postgres plan costs $6/month for 0.1 CPU and 256 MB. [Pricing | Render](https://render.com/pricing) quote: "| Less than 1 CPU | $6/month | 256 MB RAM | 100 connections | 0.1c-256mb |"
47. Render Postgres with 1 CPU and 2 GB costs $40/month and allows 100 connections. Expandable storage costs $0.30/GB. [Pricing | Render](https://render.com/pricing) quote: "| 1 CPU | $40/month | 2GB RAM | 100 connections | 1c-2g |"
48. Render workspace plans: Hobby is $0 and includes 5 GB of bandwidth. Pro is $25 flat and includes 25 GB. Both bill $0.15/GB beyond that. [Updated plans for Render workspaces](https://render.com/changelog/updated-plans-for-render-workspaces) quote: "Bandwidth ($0.15 for each additional GB)"
49. Render PITR keeps 3 days on Hobby and 7 days on Pro and up. Logical backups are kept 7 days on every plan. [Render Postgres Recovery and Backups](https://render.com/docs/postgresql-backups) quote: "Render retains logical backups for seven days after creation, regardless of your workspace plan."
50. Render regions are Oregon, Ohio, Virginia, Frankfurt and Singapore. There is no India region. [Regions – Render Docs](https://render.com/docs/regions) quote: "You can deploy Render services to any of the following regions to minimize latency for your users:"
51. On 2026-04-23, Render moved to flat workspace plans: Pro at $25 instead of $19 per member, and Scale at $499. Hobby and Pro include less bandwidth than before. Legacy workspaces moved over on 2026-08-01. Compute prices did not change. [Updated plans for Render workspaces](https://render.com/changelog/updated-plans-for-render-workspaces) quote: "There are no changes to Render's existing compute pricing."
52. Render lists connection pooling and PITR among paid Postgres features. [Pricing | Render](https://render.com/pricing) quote: "Point-in-time-recovery (PITR)"
53. On 2025-12-19, Neon raised its Free plan to 100 projects. [Changelog Dec 19, 2025 - Neon](https://neon.com/docs/changelog/2025-12-19) quote: "That's 100 separate database projects you can spin up, experiment with, and build on."
54. Neon began billing snapshot and backup storage at $0.09/GB-month from 2026-05-01. [Changelog May 08, 2026 - Neon](https://neon.com/docs/changelog/2026-05-08) quote: "Snapshots are now billed at $0.09/GB-month."
55. On 2026-10-02, Neon raised Free storage from 0.5 GB to 1 GB per project. [Changelog Oct 02, 2026 - Neon](https://neon.com/docs/changelog/2026-10-02) quote: "up from 0.5 GB. Existing projects pick up the new limit automatically."
56. On 2026-12-01, Neon cut paid egress above the included 500 GB from $0.10 to $0.09 per GB. [Changelog - Neon Docs](https://neon.com/docs/changelog) quote: "Egress on every paid plan now costs $0.09/GB, down from $0.10/GB."
57. On 2026-09-25, Supabase announced usage-based pricing for logs, with a grace period through early 2027. [Logs usage-based pricing · Supabase Changelog](https://supabase.com/changelog/50925-logs-usage-based-pricing) quote: "A grace period for existing organizations as of September 25, 2026 runs through early 2027, giving you time to understand your usage before billing begins."
58. Supabase added indirect taxes to invoices between 2026-05-01 and 2026-06-30. [Changelog | Supabase](https://supabase.com/changelog) quote: "Supabase will add applicable taxes (VAT, GST, sales tax) to invoices based on each organization's billing address, rolling out from 1 May to 30 June 2026."
59. Neon's own example prices an always-on database at 730 hours a month. [Neon Pricing](https://neon.com/pricing) quote: "Always on (730 hours a month), mostly at 0.25 CU (≈1 GB RAM), with short bursts to 0.5 CU (≈2 GB RAM): 190 CU-hours a month."
60. Supabase daily backups need no add-on on Pro. [Pricing & Fees | Supabase](https://supabase.com/pricing) quote: "Daily backups stored for 7 days"
61. Railway Pro includes $20 of usage, and only usage above $20 is billed. [Pricing Plans | Railway Docs](https://docs.railway.com/reference/pricing/plans) quote: "Similarly, the Pro plan includes $20 of resource usage per month and the same examples and billing logic apply."
62. Fly.io MPG Starter pricing line. [Pricing · Fly.io](https://fly.io/pricing/) quote: "| Starter | shared-2x · 2GB | $72 |"
63. Neon Launch workload cost. own: Inputs are $0.106/CU-hour (5), $0.35/GB-month (6), 500 GB egress included (7), snapshots at $0.09/GB-month with the first in full and the rest as deltas (8), and 730 h (59). Assumption: 0.5 GB of changed data per day, so 7 daily snapshots = 10 GB + 6 × 0.5 GB = 13 GB. At 0.5 CU: 0.5 × 730 = 365 CU-h × $0.106 = $38.69. Storage: 10 × $0.35 = $3.50. Egress: 50 GB < 500 GB = $0. Backups: 13 × $0.09 = $1.17. Total: $43.36. At 1 CU: 730 × $0.106 = $77.38, + $3.50 + $1.17 = $82.05. The optional 7-day PITR history at 0.5 GB/day ≈ 3.5 GB × $0.20 = $0.70 is not included. Backup cost moves by $0.54 for each extra 1 GB/day of churn.
64. Supabase Pro + Small workload cost. own: Inputs are the $25 plan with a $10 compute credit (16), Small at $15/month ($0.0206 × 730 = $15.04) (18), 8 GB disk included then $0.125/GB (17), 250 GB egress included (17), and daily backups for 7 days included (60). Compute: $15 − $10 = $5. Disk: (10 − 8) × $0.125 = $0.25. Egress: $0. Total: $25 + $5 + $0.25 = $30.25 ($30.29 using the hourly rate). The PITR substitute adds $100 (20).
65. Supabase with dedicated CPU. own: Large (dedicated 2 vCPU, 8 GB) at $110 (19). $25 + ($110 − $10) + $0.25 = $125.25.
66. Railway Pro workload cost. own: Inputs are $20 per vCPU-month and $10 per GB-month of RAM (27), $0.15/GB volume and $0.05/GB egress (28), backups at the volume rate (30), Pro at $20 including $20 of usage (61), and Hobby's 5 GB volume cap ruling Hobby out (26). Assumption: 3 GB of incremental backup data (0.5 GB/day × 6 days). Full CPU: $20 + RAM 2 × $10 = $20, + volume 10 × $0.15 = $1.50, + egress 50 × $0.05 = $2.50, + backups 3 × $0.15 = $0.45. Usage = $44.45, which is above $20, so the bill is $44.45. At 10% average CPU: CPU = $2, usage = $26.45, bill = $26.45. Retention is 6 days, not 7 (29).
67. Fly.io MPG Starter workload cost. own: Inputs are Starter at $72 (62), $0.28/GB storage (37), egress at $0.02/GB (US/EU) or $0.04/GB (Asia Pacific) (40), the $0 org plan (41), and backups included and kept 10 days (39). Assumption: database egress bills at the Machines rates. The MPG page lists no egress line. US/EU: $72 + 10 × $0.28 = $2.80, + 50 × $0.02 = $1.00, total $75.80. Singapore: $72 + $2.80 + 50 × $0.04 = $2.00, total $76.80.
68. Render workload cost. own: Inputs are Postgres 1 CPU / 2 GB at $40 and $0.30/GB storage (47), and Pro at $25 with 25 GB of bandwidth or Hobby at $0 with 5 GB, then $0.15/GB (48). Backups: 7-day PITR on Pro, 3-day on Hobby, logical exports kept 7 days (49). Assumption: database egress counts against workspace bandwidth. Pro: $25 + $40 + 10 × $0.30 = $3.00, + (50 − 25) × $0.15 = $3.75, total $71.75. Hobby: $0 + $40 + $3.00 + (50 − 5) × $0.15 = $6.75, total $49.75 (only 3-day PITR).
69. Railway environments copy configuration, not data. [Isolate Staging from Production for Compliance](https://railway.com/guides/isolate-staging-production.md) quote: "Sync copies configuration, not data, so databases, volumes, and bucket contents stay separate."
70. Fly.io MPG has no branching. Forking creates a new, separately billed cluster. [fly mpg fork - Fly.io](https://docs.fly.io/flyctl/cmd/fly_mpg_fork) quote: "Fork a Managed Postgres cluster into a new cluster from the source’s current"
71. Render preview environments copy datastores without their data. [Preview Environments – Render Docs](https://render.com/docs/preview-environments) quote: "Copies of datastores and persistent disks do not include data from their corresponding"
72. A search of the fetched Supabase changelog for "pric", "billing" and "$" found, inside the 12-month window, only the logs pricing (57) and taxes (58) items. It found no compute or plan price change. own: the grep output is in report.md.evidence/supa_changelog.md. The window is 2025-12-18 to 2026-12-18. The cached-egress cut is dated "Aug 27" with no year shown, so it is left out.

73. Neon scheduled snapshots are kept 35 days unless you set a shorter retention, so a 7-day daily schedule is possible. [Backup & restore - Neon Docs](https://neon.com/docs/guides/backup-restore) quote: "Scheduled snapshots are kept for 35 days unless you set a shorter retention, and 35 days is also the maximum."

## Gap pass

| Open item | First route | Second route | Outcome |
|---|---|---|---|
| Fly MPG backups docs page | fetch fly.io/docs/mpg/backups/ returned status=missing (tinyfish:404) | docs.fly.io/postgres/developer-plan table (39) | Closed via second route |
| Fly.io changelog index | community.fly.io/c/fresh-produce/26 returned an unrelated Django category page | fly.io/changelog entries for the Free plan and PITR (43) | Closed. Fly's full 12-month price history is not verified beyond these entries |
| Fly MPG storage: provisioned or used | MPG docs say "provisioned" (37) | Pricing page says "use" (37) | Conflict recorded. $2.80 either way at 10 GB |
| Fly MPG pooling on every plan | MPG docs (2025-07-10) say all plans (38) | Pricing page and Developer plan doc say Basic and up (36, 38) | Conflict recorded. The newer pages are used |
| Railway Free includes databases | Pricing table "Managed databases: No" (24) | Free plan docs say yes (24) | Conflict recorded |
| Fly MPG egress billing | MPG pricing has no egress line | Machines egress rates used as an assumption (67) | Open: assumption |
| Render: is Postgres egress counted as workspace bandwidth? | Pricing page bandwidth row (48) | Not found in the Postgres docs fetched | Open: assumption (68) |
| Render "1 CPU": dedicated or shared | Pricing page does not say (47) | render.com/docs/compute-plans: grep for "shared", "dedicated", "vCPU" and "burst" returned no lines (evidence render_compute.md) | Gap: not stated by Render on either page |
| Neon daily snapshot retention set to 7 days | Pricing lists Daily/Weekly/Monthly schedules (8) | Backup & restore docs: retention can be set, with a 35-day maximum (73) | Closed |
| Backup sizes and churn | No vendor states them | Assumed 0.5 GB/day. Sensitivity given (63, 66) | Open: assumption |
| Independent second source for prices | Vendor pricing pages | Vendor docs and changelogs (17, 37, 39, 49) | Second sources are other pages from the same vendor. No third-party comparison site was used as a source |
| Page freshness | Most pages were served from the web tool cache (the "via=cache" lines in evidence) | Page dates checked where shown: Neon pricing 2026-12-14, Supabase regions 2026-11-22, Supabase backups 2026-11-12 | Partly open: the cache age for undated pages is unknown |

## Brief check
- [x] Free tier of each: storage, compute, number of projects, what pauses or sleeps: Key Findings 1–4, 14–15, 23–24, 35–36, 45
- [x] The cheapest paid plan of each and what it includes: Key Findings 5–9, 73, 16–17, 25–26, 36, 38, 41, 46–49
- [x] The monthly cost of one workload on each, with the arithmetic shown: Key Findings 63–68
- [x] Limits that bite: connection limits and pooling, point-in-time recovery, branching, region in India or Singapore: Key Findings 10–13, 18, 20–22, 31–33, 36, 38, 42, 45, 47, 49–50, 52, 69–71
- [x] Pricing changes each vendor announced in the last 12 months: Key Findings 34, 43–44, 51, 53–58, 72
- [x] A pick for this workload, and the case where another vendor wins: Section 6, from Key Findings 63–68
