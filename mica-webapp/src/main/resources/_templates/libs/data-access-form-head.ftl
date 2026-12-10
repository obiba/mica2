<!-- Data access form (Vue + Quasar json-form bundle) -->
<link rel="stylesheet" href="${assetsPath}/js/data-access-form/mica-data-access-form.css" />
<style>
  /* Print: the card of the form and its row are flex containers, which do not grow with the space
     that page breaks add; the card then ends before the form and its border crosses the last fields.
     As blocks they follow their content. Only the page layout around the form, not the form itself. */
  @media print {
    .row:has(> [class*="col-"] > .card #data-access-form),
    .card:has(#data-access-form) {
      display: block;
    }
    /* Save/Cancel buttons: of no use on paper, and as floats they would hang below the block card. */
    .card:has(#data-access-form) > .card-footer {
      display: none;
    }
  }
</style>
