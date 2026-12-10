<#-- scripts: values are escaped by hand (js_string), not for HTML -->
<#outputformat "plainText">
<!-- Data access form: schema, definition (a JSON Forms UI schema, or the angular-schema-form definition of an older
     form revision, converted on the fly) and model (t() tokens resolved by the server) -->
<script>
    const formSchema = ${formConfig.schema!"{}"};
    formSchema.readOnly = ${formConfig.readOnly?c};
    const formDefinition = ${formConfig.definition!"['*']"};
    const formModel = ${formConfig.model!"{}"};
    const formMessages = {
        validationSuccess: "${messageJs("form-validation-success")}",
        validationError: "${messageJs("form-validation-error")}",
        validationErrorOnSubmit: "${messageJs("form-validation-submit-error")}",
        errorOnSave: "${messageJs("form-save-error")}",
        conflictOnSave: "${messageJs("form-save-conflict")}"
    };
</script>

<!-- Vue + Quasar json-form bundle, see mica-webapp/src/main/vue/data-access-form -->
<script type="module" src="${assetsPath}/js/data-access-form/mica-data-access-form.js"></script>
<script type="module">
    MicaDataAccessForm.mount('#data-access-form', {
        schema: formSchema,
        definition: formDefinition,
        model: formModel,
        contentHash: <#if formContentHash?has_content>"${formContentHash?js_string}"<#else>null</#if>,
        readOnly: formSchema.readOnly,
        lang: '${.lang}',
        contextPath: contextPath,
        messages: formMessages
    });
</script>
</#outputformat>
