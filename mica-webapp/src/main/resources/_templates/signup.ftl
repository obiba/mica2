<!DOCTYPE html>
<html lang="${.lang}">
<head>
  <#include "libs/head.ftl">
  <meta charset="utf-8">
  <meta http-equiv="X-UA-Compatible" content="IE=edge">
  <title>${config.name!""} | <@message "sign-up"/></title>
  <!-- Tell the browser to be responsive to screen width -->
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <#if authConfig.reCaptchaKey?has_content>
  <#outputformat "plainText"><script type="text/javascript">
    var onloadCallback = function() {
      grecaptcha.render('html_element', {
        'sitekey' : '${authConfig.reCaptchaKey?js_string}'
      });
    };
  </script></#outputformat>
  </#if>
</head>
<body id="signup-page" class="hold-transition login-page">
<div class="login-box">
  <div class="login-logo">
    <a href="${contextPath}/"><b>${config.name!""}</b></a>
  </div>
  <!-- /.login-logo -->
  <div class="card">
    <div class="card-body login-card-body">
      <p class="login-box-msg"><@message "sign-up-caption"/></p>

      <div id="alertFailure" class="alert alert-danger d-none">
        <small><@message "sign-up-auth-failed"/></small>
      </div>

      <form id="form" method="post">

        <#if authConfig.joinWithUsername>
          <div class="input-group mb-3">
            <input name="username" type="text" autocomplete="nope" class="form-control" placeholder="${messageAttr("username")}">
            <span class="input-group-text">
              <i class="fa-solid fa-user"></i>
            </span>
          </div>
        </#if>
        <div class="input-group mb-3">
          <input name="email" type="email" autocomplete="nope" class="form-control" placeholder="${messageAttr("email")}">
          <span class="input-group-text">
            <i class="fa-solid fa-envelope"></i>
          </span>
        </div>
        <#if config.signupWithPassword>
          <div class="input-group mb-3">
            <input name="password" type="password" autocomplete="new-password" class="form-control" placeholder="${messageAttr("password")}">
            <span class="input-group-text">
              <i class="fa-solid fa-lock"></i>
            </span>
          </div>
          <p class="text-sm"><@message "password-helper"/></p>
        </#if>

        <div class="text-center">
          <p>- <@message "personal-information"/> -</p>
        </div>

        <div class="input-group mb-3">
          <input name="firstname" type="text" class="form-control" placeholder="${messageAttr("firstname")}">
          <span class="input-group-text">
            <i class="fa-solid fa-user"></i>
          </span>
        </div>
        <div class="input-group mb-3">
          <input name="lastname" type="text" class="form-control" placeholder="${messageAttr("lastname")}">
          <span class="input-group-text">
            <i class="fa-solid fa-user"></i>
          </span>
        </div>

        <#if authConfig.languages?size gt 1>
          <div class="form-group mb-3">
            <label><@message "preferred-language"/></label>
            <select class="form-select" name="locale">
              <#list authConfig.languages as language>
                <option value="${language}"<#if language == .lang> selected</#if>><@message language/></option>
              </#list>
            </select>
          </div>
        <#else>
          <input type="hidden" name="locale" value="${authConfig.languages[0]!"en"}"/>
        </#if>

        <#list authConfig.userAttributes as attribute>
          <div class="form-group mb-3">
            <#if attribute.inputType == "checkbox">
              <div class="form-check">
                <input name="${attribute.name}" type="checkbox" value="true" class="form-check-input" id="${attribute.name}">
                <label class="form-check-label" for="${attribute.name}"><@message attribute.name/></label>
              </div>
            <#elseif attribute.values?size != 0>
              <label><@message attribute.name/></label>
              <select class="form-select" name="${attribute.name}">
                <#list attribute.values as value>
                  <option value="${value}"><@message value/></option>
                </#list>
              </select>
            <#else>
              <input name="${attribute.name}" type="${attribute.inputType}" class="form-control" placeholder="${messageAttr(attribute.name)}">
            </#if>
          </div>
        </#list>

        <#if authConfig.reCaptchaKey?has_content>
        <div id="html_element" class="mb-3"></div>
        </#if>
        <div class="d-flex justify-content-end">
          <button type="submit" class="btn btn-primary w-50">
            <i class="spinner-border spinner-border-sm" style="display: none;"></i> <@message "sign-up-submit"/>
          </button>
        </div>
      </form>

      <#if authConfig.reCaptchaKey?has_content>
      <script src="https://www.google.com/recaptcha/api.js?onload=onloadCallback&render=explicit&hl=${.lang}"
              async defer>
      </script>
      </#if>

      <#if oidcProviders?? && oidcProviders?size != 0>
        <div class="social-auth-links text-center mb-3">
          <p>- <@message "sign-up-or"/> -</p>
          <#list oidcProviders as oidc>
            <a href="${oidc.url}" class="btn btn-primary w-100">
              <@message "sign-up-with"/> ${oidc.title}
            </a>
          </#list>
        </div>
        <!-- /.social-auth-links -->
      </#if>

      <p class="mb-1">
        <a href="signin" class="text-center"><@message "already-have-a-membership"/></a>
      </p>
    </div>
    <!-- /.login-card-body -->
  </div>
</div>
<!-- /.login-box -->

<#include "libs/scripts.ftl">
<#outputformat "plainText"><script>
  const requiredFields = [
    { name: "email", title: "${messageJs("email")}" }
    <#if config.signupWithPassword>
      , { name: "password", title: "${messageJs("password")}" }
    </#if>
    , { name: "firstname", title: "${messageJs("firstname")}" }
    , { name: "lastname", title: "${messageJs("lastname")}" }
    <#if authConfig.joinWithUsername>
      , { name: "username", title: "${messageJs("username")}" }
    </#if>
    <#list authConfig.userAttributes as attribute>
      <#if attribute.required>
        , { name: "${attribute.name?js_string}", title: "${messageJs(attribute.name)}" }
      </#if>
    </#list>
    <#if authConfig.reCaptchaKey?has_content>
    , { name: "g-recaptcha-response", title: "${messageJs("captcha")}" }
    </#if>
  ];
</script></#outputformat>
<#include "libs/signup-scripts.ftl">

</body>
</html>
