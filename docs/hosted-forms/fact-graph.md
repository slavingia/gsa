# Tax returns, behind one flag

> Sahil, 2027-01-01: “Add fact graph. Keep under dedicated flag off”, then “I mean tax returns should be off as a form completely under a flag”

Tax returns are off. With the `taxReturns` flag off:

- no screen offers one
- a type that gives the form number of a tax return is refused, in America and in the agency apps, as types or as JSON
- none is in the published schema, and the coverage list counts them as off
- nothing of the IRS's engine is fetched

That covers the 1040 family, 1041, 1065, 1120, 706, 709, 720, 940 to 945, 990 and 2290. Estimated tax (1040-ES) counts as one.
A request for more time to file is not a return and stays. Nor is a W-4 or an 83(b) election. A type that leaves its form
number out can't be recognized as a return.

The flag is off in both apps and no start turns it on. `?flags=all` leaves it out. To see it, name it:

`/prototype/?start=types-irs&flags=taxReturns`

## With the flag on

A tax return needs the tax code, and this repository shouldn't hold a second copy of it. The IRS publishes its own engine
for tax rules, the [Fact Graph](https://github.com/irs-public/fact-graph), and the rules it runs in its
[withholding estimator](https://github.com/irs-public/tax-withholding-estimator). A form's type can hand that engine what
the person answered and take its figures back. The engine runs in the app. Nothing a person answers is sent to work out a figure.

Nobody at the IRS has seen, reviewed or agreed to this. The estimator's README says its code is not an official IRS tool.

## What a type says

```ts
/** Work out your tax
 *  @facts irs-2026
 *  @finish ink */
type Return = {
  /** What’s your filing status?
   *  @fact /filingStatus: status === 'Single' ? 'single' : 'headOfHousehold' */
  status: 'Single' | 'Head of household';
  /** Anyone you worked for
   *  @fact /jobs */
  jobs: {
    /** Wages
     *  @fact /jobs/#/yearToDateIncome */
    wages: Dollars;
  }[];
  /** Total tax
   *  @compute round(fact('/totalTax')) */
  tax: Dollars;
};
```

- `@facts irs-2026` names the rules. America has a fixed list of them (`RULES` in `expo/src/hosted/graph.ts`). A form can't
  give a file or an address.
- `@fact /path` tells the engine the answer. `@fact /path: rule` tells it what a rule makes of the answers. A question can
  have several. `#` is this item of a list.
- `fact('/path')` is a figure, inside any rule or sum.
- Nothing is worked out until every question that tells the engine something, and applies, has an answer.
- A figure that what the engine is told depends on is a circle, and is refused.
- An answer the engine won't take is named, and the form can't go on. The same goes for a figure it has none of. The
  engine accepts any word where it has a list of choices, so America checks those against the rules itself.
- The agency's side works every figure out again, like any other sum.

This is not in version 1 of [the schema](schema.md), which is published and doesn't change. A form that uses it has no JSON.

## The return

`expo/src/hosted/tax-return.ts` is Form 1040 for 2026 on those rules: all five filing statuses, up to 100 jobs, tips and
overtime, self-employment, interest, dividends, gains, retirement money, Social Security, unemployment and rent, the
standard or itemized deduction, the deductions for people over 65, car loans and student loans, and the credits for
children, care and low pay.

America files nothing. The form ends as a PDF of figures to copy onto a real return, and the PDF says it is not one.

It is still not a whole return. It has no schedules, no state tax, no depreciation and no figures carried from last
year. A question nobody asks counts as zero, as it does in the estimator. 

## What is checked

- The IRS's own test cases for these rules are in `graph.cases.json`: 86 households and 957 figures. All of them match.
- The short 1040 in `returns.ts`, whose brackets and credits are written by hand, is compared with the engine for 36
  households. They agree to the dollar or within one, apart from what the short one leaves out. This turned up two taxes its list of what it
  leaves out didn't name, on pay and investments over $200,000, and it names them now.
- A few cases worked by hand, for tips, self-employment, Social Security and dividends.

Two things about the estimator that a form has to know:

- `/ordinaryDividendsIncome` means the ones that are *not* qualified. On the 1040, line 3b holds both, so the form subtracts.
- As I read it, `/pub915Worksheet1Line1` takes the income tax withheld from Social Security off the benefit before working out
  how much is taxed. Publication 915 uses box 5 of the SSA-1099, which doesn't. The form tells the engine that nothing was
  withheld there, and counts the withholding with the rest. The IRS hasn't been asked about this.

## The files

`expo/phone/fact-graph/` holds the engine and the 2026 rules, written by:

`node scripts/make_fact_graph.mjs <a clone of tax-withholding-estimator>`

They come from commit `fdcf629` (November 16, 2026), the last with rules for 2026. The IRS has since moved on to 2027. The engine is
version 3.1, built by the IRS and made smaller here. Both are in the public domain (CC0). Together they are about 4 MB,
and well under 1 MB compressed. GitHub Pages serves one copy for every app.

To move to a new year, check out the commit with that year's rules, run the script, and add the year to `RULES`. Do not edit the XML.

## Not done

- A build for a phone doesn't carry the engine, so tax returns stay off there. It has only run in a browser.
- The IRS's [Direct File](https://github.com/IRS-Public/direct-file) facts go further into a return, but they are for 2024.
