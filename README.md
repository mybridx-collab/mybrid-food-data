# Food packs

Checked extracts of [Open Food Facts](https://world.openfoodfacts.org): products by country, and every product by barcode.

Records whose figures contradict each other, or were estimated rather than read from a label, are left out.
No figure is changed, except that fibre is taken off the carbohydrate of products sold only in the US and Canada, where labels count it.

## Data licences

- **Packs, basket and shelf counts:** contain information from Open Food Facts and Open Prices, which is made available here under the [Open Database License (ODbL)](https://opendatacommons.org/licenses/odbl/1-0/). They are offered under the same licence.
- **Label photographs** (branch `measured`, folder `labels`): by Open Food Facts contributors, [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/), made smaller. `index.json` links each to its product page.
- **UK food table** (`cofid-2021.xlsx`): McCance and Widdowson's Composition of Foods Integrated Dataset. Contains public sector information licensed under the [Open Government Licence v3.0](https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/). Unchanged.
- **US branded foods** (branch `probe`, `fdc.tsv.gz`): U.S. Department of Agriculture, Agricultural Research Service, FoodData Central, October 2026. Public domain, [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/).
