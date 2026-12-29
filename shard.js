/* Which file of the published look-up holds a barcode: its last four digits, so 10,000 small files of much the same size. Shared by the
   update that writes them and the app that reads one. */
'use strict';
/* the US government's list is a fallback and far smaller: 1,000 files */
module.exports = { name: function (gtin) { return String(gtin).slice(-4); }, usda: function (gtin) { return String(gtin).slice(-3); } };
