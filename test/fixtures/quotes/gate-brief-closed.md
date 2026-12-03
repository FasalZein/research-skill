<!-- Made for the tests from the real report reports/gate-brief-ticked.md: its Key Findings replaced by quoted findings against pages/424b4-excerpt.txt; the rest as written. -->
# Research: Anthropic IPO — first-party announcements and filings

Research date: 2026-12-02. Sources are what I fetched in this run. Dollar figures in the financial tables are in millions, as in the prospectus.

## TL;DR
Anthropic, PBC priced its IPO at **$83.00 per share** on 2026-11-18. That is above the $70–$78 range in S-1/A No. 2 and No. 3. The base deal was 980,000,000 Class A shares for **$81.34B gross**. The underwriters then exercised their 147M-share option in full, and the IPO closed on 2026-11-20 with 1,127,000,000 shares sold. The stock trades on the **Nasdaq Global Select Market as "ANT"**. First trade was 2026-11-19. Goldman Sachs and Morgan Stanley are the lead representatives.

Unusual features:
- A $26.0B concurrent private placement of non-voting Class N stock to strategic partners.
- A multi-class structure in which a Founder LLC holds a Class F share worth 50.1% of the vote.
- A Long-Term Benefit Trust (LTBT) that elects a majority of the board.
- Net loss of $104.0B for the nine months ended 2026-09-30, driven by non-cash fair-value charges.

## Brief check
- [x] offer price: TL;DR
- [x] price range history: Gap pass row 2
- [x] shares offered: TL;DR
- [x] gross proceeds: TL;DR
- [x] valuation, basic and fully diluted: gap (Gap pass row 4)
- [x] ticker and exchange: Key Findings
- [x] first trade date: Key Findings
- [x] underwriters: Key Findings
- [x] share classes and voting structure: Key Findings
- [x] Long-Term Benefit Trust and governance terms: Key Findings
- [x] lock-ups: Key Findings
- [x] use of proceeds: Key Findings
- [x] key financials: revenue, losses, growth: Key Findings
- [x] risk factors that stand out: Key Findings
- [x] what is unusual versus a normal IPO: Unusual vs a normal IPO

## Key Findings

### Confirmed, first-party
- More than 11,900 customers each brought in over $100,000 of revenue in the trailing twelve months. [424B4 excerpt](./pages/424b4-excerpt.txt) quote: "more than 11,900 customers that each contributed over $100,000 in revenue"
- Revenue for the nine months was $21.9 billion. [424B4 excerpt](./pages/424b4-excerpt.txt) quote: "Revenue | $21.9 billion"
- The offer price is $83.00 per share, and the shares list on Nasdaq as ANT. [424B4 excerpt](./pages/424b4-excerpt.txt) quote: "The initial public offering price is $83.00 per share" and quote: "under the symbol 'ANT.'"
- Officers and directors are locked up for 180 days, subject to exceptions. [424B4 excerpt](./pages/424b4-excerpt.txt) quote: "subject to certain exceptions, not to sell shares for 180 days"
- Basic value at the offer price is about $1.10 trillion. own: 13.22 billion shares times $83.00
## Unusual vs a normal IPO
- Priced 6.4% above the top of the range ($83 vs $78), with the base share count raised 19% (825M → 980M). These two ratios are my calculation.
- Founder LLC voting share (Class F, 50.1%) is separate from economic ownership, and a trust holds the right to elect a board majority.
- A $26B strategic private placement of non-voting stock at the IPO price, with buyers who are also suppliers or customers. Total raise, with the placement, is about $119.5B.
- Net loss of $104.0B against $33.2B revenue, driven by fair-value remeasurement of convertible instruments caused by the higher valuation.
- A pre-IPO pledge of 5% of equity to a public-good fund, with step-ups of 2% as the share price rises.
- Concurrent offerings in Australia, Canada, parts of the EEA, Japan, Switzerland and the UK (8-K Item 8.01), and a retail-platform distribution (Robinhood and CommSec both host the prospectus).
- Early lock-up release: up to 10% of some insiders' lock-up securities may be sold from day one.

## Recommendations
1. For anything that needs exact terms (LTBT amendment thresholds, Class F sunset mechanics, fully diluted share count), read the SEC-hosted 424B4 and the "Description of Capital Stock" section directly.
2. Before quoting a valuation, state the share base. The prospectus supports about $1.10T on outstanding shares. The $1.4–1.5T figures come from press reports and my inference from them.
3. Check the greenshoe-adjusted totals (1,127M shares) rather than the headline 980M.
4. For any post-IPO claim after 2026-11-25 (lock-up releases, analyst initiations, first 10-Q), re-check EDGAR; I stopped at the 2026-12-01 filing list.

## Evidence Trail
- https://www.anthropic.com/news/anthropic-prices-initial-public-offering — pricing press release (read in full; undated page).
- https://www.anthropic.com/news/s1-sec — S-1 filing announcement, 2026-10-26.
- https://www.sec.gov/cgi-bin/browse-edgar?action=getcompany&CIK=0002130357 — EDGAR filing list (CIK 2130357; S-1, 424B4, EFFECT, CERT, 8-A12B, 8-K, S-8, Forms 3 and 4). Latest entry seen: Form 4, 2026-12-01.
- https://cdn.robinhood.com/app_assets/ipoa/rhuk/ANT/prospectus.pdf — copy of the 424B4 (SEC acc. 0001628280-26-074944), 2026-11-19. Read through grep, not end to end.
- https://www.sec.gov/Archives/edgar/data/2130357/000162828026075973/ant-20261119.htm — closing 8-K, 2026-11-25.
- S-1 (…067168/anthropicpbc-sx1.htm), S-1/A-1 (…068676), S-1/A-2 (…072484), S-1/A-3 (…074338) on sec.gov — range history.
- CNBC, AP, NPR, TechCrunch, Investing.com (Reuters), IPOScoop, Leverage Shares — secondary.

## Gap pass
| Open item | First route | Second route | Outcome |
|---|---|---|---|
| Pricing date and offer terms | Anthropic press release | CNBC/NPR 2026-11-18, EDGAR EFFECT 2026-11-18 | Closed |
| Price range history | S-1/A-2 and A-3 text | S-1 and A-1 (blank range); TechCrunch 2026-11-10 | Closed |
| Greenshoe exercised, final share count | 8-K Item 8.01 on sec.gov | Anthropic closing release https://www.anthropic.com/news/ipo-close | Closed |
| Fully diluted valuation | Grep of Robinhood copy of 424B4 | TechCrunch and Reuters reports | Gap: no first-party fully diluted figure found (the SEC-hosted 424B4 was not re-grepped for this) |
| Nasdaq listing notice | EDGAR 8-A12B and CERT entries | Nasdaq newsroom post 2026-11-19 and Anthropic closing release | Closed for listing, symbol and first trade; no separate notice document exists beyond the CERT filing, as far as I found |
| Underwriter press release | Pricing release (prospectus contacts only) | Anthropic closing release names every underwriter tier; pricing FWP on sec.gov | Closed; no separate Goldman or Morgan Stanley release found in search |
| 424B4 column headers and the $21.9B period | Grep of Robinhood copy | SEC-hosted 424B4 saved file, table header and footnote | Closed: columns FY2023–25 and 9M 2025/2026; $21.9B is Q3 2026 |
| LTBT and Class F details | Keyword grep | SEC 424B4 sections on Class F sunset and LTBT trustees | Closed for trustee count, appointment and removal, and Class F sunset; amendment thresholds for LTBT terms not read |
| Cash flow | Not extracted | SEC 424B4 cash flow table | Closed |
| SEC-hosted 424B4 | Robinhood-hosted copy | SEC copy at sec.gov/Archives/.../anthropicpbc-424b4.htm, same accession; the grep checks above ran on it | Closed |

## Gaps / Uncertainty
- No first-party fully diluted valuation found; the $1.4T and $1.5T figures are press reports. The $1.10T figure is my own arithmetic.
- The 424B4 is a 34,715-line file read by targeted sections, not end to end. LTBT amendment thresholds, compute commitments and the full risk-factor text are not covered.
- Day-one trading figures other than the open ($111.50, confirmed by Nasdaq) rest on press reports; the "largest IPO on record" claim is a press claim.
- No separate Nasdaq listing-notice document or underwriter-issued press release was found.
- EDGAR's search-index endpoint returned broad, unrelated hits; the company filing list was the working route.
