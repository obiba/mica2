<#-- scripts: values are escaped by hand (js_string), not for HTML -->
<#outputformat "plainText">
<!-- Script for the cart and the documents list pages -->
<script src="${assetsPath}/js/mica-tables.js"></script>

<script src="${assetsPath}/libs/node_modules/vue/dist/vue.global.js"></script>
<script src="${assetsPath}/libs/node_modules/rql/dist/rql.js"></script>
<script src="${assetsPath}/js/vue-mica-search/libs/result-parsers.js"></script>
<script src="${assetsPath}/js/vue-mica-search/result.js"></script>
<script src="${assetsPath}/js/mica-query.js"></script>

<script>
  const Mica = {
    config: ${configJson!"{}"},
    locale: "${.lang}",
    defaultLocale: "${defaultLang}"
  };

  Mica.setIsLocked = ${set.locked?c};
  Mica.isAdministrator = ${isAdministrator?c};
  Mica.useOnlyOpalTaxonomiesForCoverage = ${useOnlyOpalTaxonomiesForCoverage?c};

  Mica.tr = {
    "variables": "${messageJs("variables")}",
    "variable": "${messageJs("variable")}",
    "datasets": "${messageJs("datasets")}",
    "studies": "${messageJs("studies")}",
    "networks": "${messageJs("networks")}",
    "network": "${messageJs("network")}",
    "initiatives": "${messageJs("initiatives")}",
    "initiative": "${messageJs("initiative")}",
    "protocol": "${messageJs("protocol")}",
    "protocols": "${messageJs("protocols")}",
    "name": "${messageJs("name")}",
    "label": "${messageJs("label")}",
    "annotations": "${messageJs("annotations")}",
    "study": "${messageJs("study")}",
    "dataset": "${messageJs("dataset")}",
    "population": "${messageJs("population")}",
    "data-collection-event": "${messageJs("data-collection-event")}",
    "dce": "${messageJs("search.study.dce-name")}",
    "acronym": "${messageJs("acronym")}",
    "valueType": "${messageJs("value-type")}",
    "text-type": "${messageJs("text-type")}",
    "integer-type": "${messageJs("integer-type")}",
    "decimal-type": "${messageJs("decimal-type")}",
    "boolean-type": "${messageJs("boolean-type")}",
    "binary-type": "${messageJs("binary-type")}",
    "date-type": "${messageJs("date-type")}",
    "datetime-type": "${messageJs("datetime-type")}",
    "point-type": "${messageJs("point-type")}",
    "linestring-type": "${messageJs("linestring-type")}",
    "polygon-type": "${messageJs("polygon-type")}",
    "locale-type": "${messageJs("locale-type")}",
    "type": "${messageJs("type")}",
    "study-design": "${messageJs("study-design")}",
    "data-sources-available": "${messageJs("data-sources-available")}",
    "participants": "${messageJs("participants")}",
    "individual": "${messageJs("individual")}",
    "harmonization": "${messageJs("harmonization")}",
    "collected": "${messageJs("collected")}",
    "harmonized": "${messageJs("harmonized")}",
    "dataschema": "${messageJs("Dataschema")}",
    "no-variable-found": "${messageJs("no-variable-found")}",
    "no-dataset-found": "${messageJs("no-dataset-found")}",
    "no-study-found": "${messageJs("no-study-found")}",
    "no-network-found": "${messageJs("no-network-found")}",
    "no-variable-added": "${messageJs("sets.cart.no-variable-added")}",
    "variables-added-to-cart": "${messageJs("variables-added-to-cart")}",
    "no-variable-added-set": "${messageJs("sets.set.no-variable-added")}",
    "variable-added-to-set": "${messageJs("variable-added-to-set")}",
    "variables-added-to-set": "${messageJs("variables-added-to-set")}",
    "no-study-added": "${messageJs("sets.cart.no-study-added")}",
    "studies-added-to-cart": "${messageJs("studies-added-to-cart")}",
    "no-network-added": "${messageJs("sets.cart.no-network-added")}",
    "networks-added-to-cart": "${messageJs("networks-added-to-cart")}",
    "data-access-request": "${messageJs("data-access-request")}",
    "count-warning": "${messageJs("count-warning")}"
  };

  Mica.querySettings = {
    variable: {
      fields: ['${searchVariableFields?join("', '")}'],
      sortFields: ['${searchVariableSortFields?join("', '")}']
    },
    dataset: {
      fields: ['${searchDatasetFields?join("', '")}'],
      sortFields: ['${searchDatasetSortFields?join("', '")}']
    },
    study: {
      fields: ['${searchStudyFields?join("', '")}'],
      sortFields: ['${searchStudySortFields?join("', '")}']
    },
    network: {
      fields: ['${searchNetworkFields?join("', '")}'],
      sortFields: ['${searchNetworkSortFields?join("', '")}']
    }
  };

  Mica.display = {
    variableColumns: ["label+description", "valueType", "annotations", "type", "study", "population", "data-collection-event", "dataset"],
    variableColumnsHarmonization: ["label+description", "valueType", "annotations", "initiative", "protocol"],
    variableColumnsIndividual: ["label+description", "valueType", "annotations", "study", "population", "data-collection-event", "dataset"],

    studyColumns: ["name", "type", "study-design", "data-sources-available", "participants"],
    studyColumnsHarmonization: ["name"],
    studyColumnsIndividual: ["name", "study-design", "data-sources-available", "participants"],

    networkColumns: ["name"],
    networkColumnsHarmonization: ["name"],
    networkColumnsIndividual: ["name"]
  };

  Mica.defaultSearchMode = "${defaultSearchMode}";

  const taxonomyTitleFinder = new TaxonomyTitleFinder();

  // clear any previous selections from local storage
  const variablesCartStorage = new MicaSetStorage('cart');
  const studiesCartStorage = new MicaSetStorage('scart');
  const networksCartStorage = new MicaSetStorage('ncart');

  const totalCounts = {
    <#if variablesCartEnabled>
    variablesCount: ${sets.variablesCart.count?c},
    </#if>

    <#if studiesCartEnabled>
    studiesCount: ${sets.studiesCart.count?c},
    </#if>

    <#if networksCartEnabled>
    networksCount: ${sets.networksCart.count?c},
    </#if>

    <#if rc.requestUri?starts_with("/list/")>
    currentSetIdentifiersCount: ${set.identifiers?size?c},
    </#if>
  };


  // cart
  <#if variablesCartEnabled>
  const onVariablesCartAdd = function(id) {
    VariablesSetService.addQueryToCart('variable(in(Mica_variable.sets,' + id + '),limit(0,10000),fields(variableType))', function(cart, oldCart) {
      VariablesSetService.showCount('#cart-count', cart, '${.lang}');
      if (cart.count === oldCart.count) {
        MicaService.toastInfo("${messageJs("sets.cart.no-variable-added")}");
      } else {
        const count = cart.count - oldCart.count;
        MicaService.toastSuccess(count === 1
          ? "${messageJs("variable-added-to-cart")}"
          : "${messageJs("variables-added-to-cart")}".replace('{0}', count.toLocaleString('${.lang}')));
      }
    });
  };
  </#if>

  const app = MicaVueApp.createApp({
    // Mount target: #query-vue-container
      data() {
        return {
          from: 0,
          size: DEFAULT_PAGE_SIZE,
          variableSelections: [],
          studySelections: [],
          networkSelections: [],
          hasResult: false,
          pagination: null,
          pageSizeSelector: null,
          studyClassName: Mica.defaultSearchMode,
          hasCheckboxes: !Mica.setIsLocked || Mica.isAdministrator,
          individualSubCount: "0",
          harmonizationSubCount: "0",
          countWarning: false
        };
      },
      methods: {
        onResult(payload) {
          this.countWarning = false;
          const data = payload.response;

          if (data) {
            let dto = 'variableResultDto';
            let totalCount = 0;

            switch (payload.type) {
              case TYPES.VARIABLES:
                dto = 'variableResultDto';
                totalCount = (window.location.pathname === '/cart' ? totalCounts.variablesCount : totalCounts.currentSetIdentifiersCount) || 0;
                break;
              case TYPES.STUDIES:
                dto = 'studyResultDto';
                totalCount = totalCounts.studiesCount || 0;
                break;
              case TYPES.NETWORKS:
                dto = 'networkResultDto';
                totalCount = totalCounts.networksCount || 0;
                break;
            }

            let result = (data[dto] || {totalHits: 0});

            let badTotals = totalCount - result.totalHits < 0;

            if (this.studyClassName === 'Study') {
              this.individualSubCount = totalCount === 0 ? totalCount : (result.totalHits).toLocaleString(Mica.locale);
              this.harmonizationSubCount = totalCount === 0 ? totalCount : (Math.max(totalCount - result.totalHits, 0)).toLocaleString(Mica.locale);
            } else {
              this.harmonizationSubCount = totalCount === 0 ? totalCount : (result.totalHits).toLocaleString(Mica.locale);
              this.individualSubCount = totalCount === 0 ? totalCount : (Math.max(totalCount - result.totalHits, 0)).toLocaleString(Mica.locale);
            }

            this.pagination.update(result.totalHits, this.size, (this.from/this.size)+1);
            this.hasResult = result.totalHits > 0;
            this.pageSizeSelector.update(this.size);

            if (badTotals) {
              MicaService.toastWarning("${messageJs("count-warning")}");

              this.countWarning = true;
              this.verifyTotalCount();
            }
          }
        },
        onSelectionChanged(payload) {
          let count = 0;

          let defaultType;
          if (Mica.config.isCartEnabled && (Mica.config.isCollectedDatasetEnabled || Mica.config.isHarmonizedDatasetEnabled)) {
            defaultType = TYPES.VARIABLES
          } else if (Mica.config.isStudiesCartEnabled && !Mica.config.isSingleStudyEnabled) {
            defaultType = TYPES.STUDIES;
          } else if (Mica.config.isNetworksCartEnabled && Mica.config.isNetworkEnabled && !Mica.config.isSingleNetworkEnabled) {
            defaultType = TYPES.NETWORKS;
          }

          let type = this.currentWindowLocationSearch()['type'] || defaultType;
          let selectionCountClassName = '.selection-count';

          switch (type) {
            case TYPES.VARIABLES:
              variablesCartStorage.deselectAll();
              this.variableSelections = payload.selections || [];
              variablesCartStorage.selectAll(this.variableSelections);
              count = variablesCartStorage.getSelections().length;
              break;
            case TYPES.STUDIES:
              studiesCartStorage.deselectAll();
              this.studySelections = payload.selections || [];
              studiesCartStorage.selectAll(this.studySelections);
              count = studiesCartStorage.getSelections().length;

              selectionCountClassName = '.studies-selection-count';
              break;
            case TYPES.NETWORKS:
              networksCartStorage.deselectAll();
              this.networkSelections = payload.selections || [];
              networksCartStorage.selectAll(this.networkSelections);
              count = networksCartStorage.getSelections().length;

              selectionCountClassName = '.networks-selection-count';
              break;
          }

          if (count === 0) {
            $(selectionCountClassName).hide();
            $('#delete-all-message').show();
            $('#delete-selected-message').hide();
          } else {
            $(selectionCountClassName).text(count.toLocaleString('${.lang}')).show();
            $('#delete-all-message').hide();
            $('#delete-selected-message').show();
          }
        },
        onTabChanged(tab) {
          this.size = DEFAULT_PAGE_SIZE;
          this.from = 0;
          this.doQuery(tab);
        },
        onPagination(data) {
          this.from = data.from;
          $('#loadingSet').show();
          this.doQuery();
        },
        onPageSizeChanged(data) {
          this.size = data.size;
          $('#loadingSet').show();
          this.doQuery();
        },
        onStudyClassNameChange(newClassName) {
          this.studyClassName = newClassName;
          this.from = 0;

          $('#loadingSet').show();
          this.doQuery();
        },
        currentWindowLocationSearch() {
          const search = window.location.search;
          let urlParts = {}

          if (search) {
            const index = search.indexOf('?')
            if (index > -1) {
              const params = search.substring(index + 1).split('&');
              params.forEach(param => {
                const parts = param.split('=');
                urlParts[parts[0]] = parts[1] || "";
              });
            }
          }

          return urlParts;
        },
        convertNumber(num, locale) {
          const { format } = new Intl.NumberFormat(locale);
          const [, decimalSign] = /^0(.)1$/.exec(format(0.1));
          return +num
          .replace(new RegExp('[^' + decimalSign + '\\d]', 'g'), '')
          .replace(decimalSign, '.');
        },
        verifyTotalCount() {
          let tab = this.currentWindowLocationSearch()['type'];

          let setId = '${set.id?js_string}';

          <#if studiesSet??>
          let studySetId = '${studiesSet.id?js_string}';
          <#else>
          let studySetId = '';
          </#if>

          <#if networksSet??>
          let networkSetId = '${networksSet.id?js_string}';
          <#else>
          let networkSetId = '';
          </#if>

          let totalVerificationTree = null;
          let resultDto = 'variableResultDto';
          let totalCount = 0;

          if (!tab || tab === 'variables') {
            totalVerificationTree = new RQL.QueryTree();
            let targetQuery = new RQL.Query(TARGETS.VARIABLE);
            totalVerificationTree.addQuery(null, targetQuery);

            totalVerificationTree.addQuery(targetQuery, new RQL.Query('in', ['Mica_variable.sets', setId]));
            totalVerificationTree.addQuery(targetQuery, new RQL.Query('limit', [0, 0]));

            totalVerificationTree.addQuery(null, new RQL.Query('locale', ['${.lang}']));

            resultDto = 'variableResultDto';
            totalCount = (window.location.pathname === '/cart' ? totalCounts.variablesCount : totalCounts.currentSetIdentifiersCount) || 0;
          } else if (tab && tab === 'studies' && studySetId) {
            totalVerificationTree = new RQL.QueryTree();
            let studyTargetQuery = new RQL.Query(TARGETS.STUDY);
            totalVerificationTree.addQuery(null, studyTargetQuery);

            totalVerificationTree.addQuery(studyTargetQuery, new RQL.Query('in', ['Mica_study.sets', studySetId]));
            totalVerificationTree.addQuery(studyTargetQuery, new RQL.Query('limit', [0, 0]));

            totalVerificationTree.addQuery(null, new RQL.Query('locale', ['${.lang}']));

            resultDto = 'studyResultDto';
            totalCount = totalCounts.studiesCount || 0;
          } else if (tab && tab === 'networks' && networkSetId) {
            totalVerificationTree = new RQL.QueryTree();
            let networkTargetQuery = new RQL.Query(TARGETS.NETWORK);
            totalVerificationTree.addQuery(null, networkTargetQuery);

            totalVerificationTree.addQuery(networkTargetQuery, new RQL.Query('in', ['Mica_network.sets', networkSetId]));
            totalVerificationTree.addQuery(networkTargetQuery, new RQL.Query('limit', [0, 0]));

            totalVerificationTree.addQuery(null, new RQL.Query('locale', ['${.lang}']));

            resultDto = 'networkResultDto';
            totalCount = totalCounts.networksCount || 0;
          }

          if (totalVerificationTree) {
            let url = '/ws/' + (!tab ? 'variables' : tab) + '/_rql?query=' + totalVerificationTree.serialize();
            axios.get(MicaService.normalizeUrl(url)).then(function (response){

              if (response.data) {
                let result = (response.data[resultDto] || {totalHits: 0});

                if (result.totalHits !== totalCount && convertedIndividualCount + convertedHarmoCount !== totalCount) {
                  this.countWarning = true;
                } else {
                  this.countWarning = false;
                }

                let convertedIndividualCount = this.convertNumber(this.individualSubCount, '${.lang}');
                let convertedHarmoCount = this.convertNumber(this.harmonizationSubCount, '${.lang}');

                if (this.studyClassName === 'Study') {
                  this.harmonizationSubCount = (Math.max(result.totalHits - convertedIndividualCount, 0)).toLocaleString(Mica.locale);
                } else {
                  this.individualSubCount = (Math.max(result.totalHits - convertedHarmoCount, 0)).toLocaleString(Mica.locale);
                }
              }

            }.bind(this));
          }
        },
        doQuery(tab) {
          tab = tab ? tab : this.currentWindowLocationSearch()['type'];

          if (!tab) {
            if (Mica.config.isCartEnabled && (Mica.config.isCollectedDatasetEnabled || Mica.config.isHarmonizedDatasetEnabled)) {
              tab = TYPES.VARIABLES
            } else if (Mica.config.isStudiesCartEnabled && !Mica.config.isSingleStudyEnabled) {
              tab = TYPES.STUDIES;
            } else if (Mica.config.isNetworksCartEnabled && Mica.config.isNetworkEnabled && !Mica.config.isSingleNetworkEnabled) {
              tab = TYPES.NETWORKS;
            }
          }

          let studyTypeSelection = {all: false, study: this.studyClassName === 'Study', harmonization: this.studyClassName === 'HarmonizationStudy'};

          this.hasResult = false;

          let setId = '${set.id?js_string}';

          <#if studiesSet??>
          let studySetId = '${studiesSet.id?js_string}';
          <#else>
          let studySetId = '';
          </#if>

          <#if networksSet??>
          let networkSetId = '${networksSet.id?js_string}';
          <#else>
          let networkSetId = '';
          </#if>

          let resultEventName = 'variables-results';
          let resultType = 'variables';

          let tree = new RQL.QueryTree();

          if (!tab || tab === 'variables') {
            if (!Mica.config.isCollectedDatasetEnabled) {
              this.studyClassName = 'HarmonizationStudy';
              studyTypeSelection = {all: false, study: this.studyClassName === 'Study', harmonization: this.studyClassName === 'HarmonizationStudy'};
            }

            let targetQuery = new RQL.Query(TARGETS.VARIABLE);
            tree.addQuery(null, targetQuery);

            tree.addQuery(targetQuery, new RQL.Query('in', ['Mica_variable.sets', setId]));

            tree.addQuery(targetQuery, new RQL.Query('limit', [this.from, this.size]));
            tree.addQuery(targetQuery, new RQL.Query('fields', ['${searchVariableFields?join("', '")}']));
            tree.addQuery(targetQuery, new RQL.Query('sort', ['${searchVariableSortFields?join("', '")}']));

            let studyTargetQuery = new RQL.Query(TARGETS.STUDY);
            tree.addQuery(null, studyTargetQuery);
            tree.addQuery(studyTargetQuery, new RQL.Query('in', ['Mica_study.className', this.studyClassName]));
          } else if (tab && tab === 'studies' && studySetId) {
            resultEventName = 'studies-results';
            resultType = 'studies';

            let studyTargetQuery = new RQL.Query(TARGETS.STUDY);
            tree.addQuery(null, studyTargetQuery);

            tree.addQuery(studyTargetQuery, new RQL.Query('and', [new RQL.Query('in', ['Mica_study.className', this.studyClassName]), new RQL.Query('in', ['Mica_study.sets', studySetId])]));

            tree.addQuery(studyTargetQuery, new RQL.Query('limit', [this.from, this.size]));
            tree.addQuery(studyTargetQuery, new RQL.Query('fields', ['${searchStudyFields?join("', '")}']));
            tree.addQuery(studyTargetQuery, new RQL.Query('sort', ['${searchStudySortFields?join("', '")}']));
          } else if (tab && tab === 'networks' && networkSetId) {
            resultEventName = 'networks-results';
            resultType = 'networks';

            let networkTargetQuery = new RQL.Query(TARGETS.NETWORK);
            tree.addQuery(null, networkTargetQuery);

            tree.addQuery(networkTargetQuery, new RQL.Query('in', ['Mica_network.sets', networkSetId]));

            tree.addQuery(networkTargetQuery, new RQL.Query('limit', [this.from, this.size]));
            tree.addQuery(networkTargetQuery, new RQL.Query('fields', ['${searchNetworkFields?join("', '")}']));
            tree.addQuery(networkTargetQuery, new RQL.Query('sort', ['${searchNetworkSortFields?join("', '")}']));

            let studyTargetQuery = new RQL.Query(TARGETS.STUDY);
            tree.addQuery(null, studyTargetQuery);
            tree.addQuery(studyTargetQuery, new RQL.Query('in', ['Mica_study.className', this.studyClassName]));
          }

          tree.addQuery(null, new RQL.Query('locale', ['${.lang}']));

          let url = '/ws/' + resultType + '/_rql?query=' + tree.serialize();

          axios
            .get(MicaService.normalizeUrl(url))
            .then((response) => {
              $('#loadingSet').hide();

              EventBus.$emit(resultEventName, {
                studyTypeSelection,
                type: resultType,
                response: response.data,
                from: this.from,
                size: this.size
              });
            });
        }
      },
      beforeMount() {
        this._onResultHandler = this.onResult.bind(this);
        EventBus.register("variables-results", this._onResultHandler);
        EventBus.register("studies-results", this._onResultHandler);
        EventBus.register("networks-results", this._onResultHandler);
      },
      mounted() {
        this.pagination = new OBiBaPagination('obiba-pagination-top', true, this.onPagination),
        this.pageSizeSelector = new OBiBaPageSizeSelector('obiba-page-size-selector-top', DEFAULT_PAGE_SIZES, DEFAULT_PAGE_SIZE, this.onPageSizeChanged);

        this._onSelectionChangedHandler = this.onSelectionChanged.bind(this);
        EventBus.register('variables-selections-updated', this._onSelectionChangedHandler);
        EventBus.register('studies-selections-updated', this._onSelectionChangedHandler);
        EventBus.register('networks-selections-updated', this._onSelectionChangedHandler);

        let url = '/ws/taxonomies/_filter?target=' + TARGETS.VARIABLE;
        let studyTaxonomyurl = '/ws/taxonomies/_filter?target=' + TARGETS.STUDY;
        let networkTaxonomyUrl = '/ws/taxonomies/_filter?target=' + TARGETS.NETWORK;

        axios.all([axios.get(MicaService.normalizeUrl(url)), axios.get(MicaService.normalizeUrl(studyTaxonomyurl)), axios.get(MicaService.normalizeUrl(networkTaxonomyUrl))]).
          then(axios.spread((...responses) => {
            let taxonomies = [];

            responses.forEach((response) => {
              for (let taxo of response.data) {
                taxonomies[taxo.name] = taxo;
              }
            });

            taxonomyTitleFinder.initialize(taxonomies);

            MicaFilters.taxonomyTitle = (input) => {
              const [taxonomy, vocabulary, term] = input.split(/\./);
              return taxonomyTitleFinder.title(taxonomy, vocabulary, term) || input;
            };

            let setType = this.currentWindowLocationSearch()['type'];
            let totalCount = 0;

            if (!setType || setType === 'variables') {
              totalCount = totalCounts.variablesCount;
            } else if (setType && setType === 'studies') {
              totalCount = totalCounts.studiesCount;
            } else if (setType && setType === 'networks') {
              totalCount = totalCounts.networksCount;
            }

            this.doQuery(setType);
          }));
      },
      beforeUnmount() {
        EventBus.unregister("variables-results", this._onResultHandler);
        EventBus.unregister("studies-results", this._onResultHandler);
        EventBus.unregister("networks-results", this._onResultHandler);
        EventBus.unregister('variables-selections-updated', this._onSelectionChangedHandler);
        EventBus.unregister('studies-selections-updated', this._onSelectionChangedHandler);
        EventBus.unregister('networks-selections-updated', this._onSelectionChangedHandler);
      }
    });
  app.config.compilerOptions.whitespace = 'condense';
  app.mount('#query-vue-container');
</script>

<#include "special-char-codec.ftl">
</#outputformat>
