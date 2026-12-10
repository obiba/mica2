<!-- Macros -->
<#include "models/data-access-form.ftl">

<!DOCTYPE html>
<html lang="${.lang}">
<head>
  <#include "libs/head.ftl">
  <#include "libs/data-access-form-head.ftl">
  <title>${config.name!""} | <@message "data-access-form"/> ${dar.id}</title>
</head>
<body id="data-access-form-page" class="hold-transition sidebar-mini layout-fixed layout-navbar-fixed sidebar-expand-lg">
<!-- Site wrapper -->
<div class="app-wrapper">

  <!-- Navbar -->
  <#include "libs/aside-navbar.ftl">
  <!-- /.navbar -->

  <!-- Sidebar -->
  <#include "libs/data-access-sidebar.ftl">
  <!-- /.sidebar -->

  <!-- Content Wrapper. Contains page content -->
 <div class="app-main flex-fill">
    <!-- Content Header (Page header) -->
    <section class="content-header bg-info mb-4">
      <div class="container-fluid">
        <div class="row">
          <div class="col-sm-6">
            <h1 class="m-0">
              <span class="text-white-50"><@message "data-access-form"/> /</span> ${dar.id}
            </h1>
          </div>
          <div class="col-sm-6">
            <#include "libs/data-access-breadcrumb.ftl">
          </div>
        </div>
      </div><!-- /.container-fluid -->
    </section>

    <!-- Main content -->
    <section class="content">
      <div class="container-fluid">

      <#if dar.archived>
        <div class="ribbon-wrapper ribbon-xl">
          <div class="ribbon bg-warning text-xl">
              <@message "archived-title"/>
          </div>
        </div>
      </#if>

      <#if dataAccessCalloutsEnabled>
        <div class="row d-print-none">
          <div class="col-12">
            <div id="data-access-form-callout" class="callout callout-info">
              <p>
                  <@message "data-access-form-callout"/>
              </p>
            </div>
          </div>
          <!-- /.col-12 -->
        </div>
        <!-- /.row -->
      </#if>

      <div class="row">
        <div class="col-sm-12 <#if dataAccessInstructionsEnabled || (dar.variablesSet?? || variablesEnabled)>col-lg-8<#else>col-lg-12</#if>">
          <div class="card card-primary card-outline">
            <div class="card-header d-print-none">
              <h3 class="card-title">
                <#if accessConfig.preliminaryEnabled><@message "main-form"/><#else><@message "application-form"/></#if>
              </h3>
              <div>
                <#if permissions?seq_contains("EDIT")>
                  <#if formConfig.readOnly>
                  <span class="float-end border-start ms-2 ps-2">
                    <a class="btn btn-primary" href="${dar.id}?edit=true"><i class="fa-solid fa-pen"></i> <@message "edit"/></a>
                  </span>
                  <#else>
                  <span class="float-end border-start ms-2 ps-2">
                    <a class="btn btn-primary" href="#" onclick="MicaDataAccessForm.save('${dar.id}'); return false;"><@message "save"/></a>
                    <a class="btn btn-secondary" href="${dar.id}"><@message "cancel"/></a>
                  </span>
                  </#if>
                </#if>
                <#if permissions?seq_contains("EDIT_STATUS")>
                  <span class="float-end">
                    <#if dar.status == "OPENED" || dar.status == "CONDITIONALLY_APPROVED">
                      <#if formConfig.readOnly>
                      <button type="button" class="btn btn-info" data-bs-toggle="modal"
                              data-bs-target="#modal-submit"><@message "submit"/></button>
                      </#if>
                      <button type="button" class="btn btn-success"
                              onclick="MicaDataAccessForm.validate()"><@message "validate"/></button>
                    <#elseif dar.status == "APPROVED" && !accessConfig.approvedFinal>
                      <button type="button" class="btn btn-outline-secondary" data-bs-toggle="modal"
                              data-bs-target="#modal-cancel-approve"><@message "cancel-approval"/></button>
                    <#elseif dar.status == "REJECTED" && !accessConfig.rejectedFinal>
                      <button type="button" class="btn btn-outline-secondary" data-bs-toggle="modal"
                              data-bs-target="#modal-cancel-reject"><@message "cancel-rejection"/></button>
                    <#else>
                      <button type="button" class="btn btn-primary"
                              data-bs-toggle="modal" data-bs-target="#modal-reopen"><@message "reopen"/></button>
                      <#if (dar.status == "SUBMITTED" && accessConfig.withReview)>
                        <button type="button" class="btn btn-primary"
                                data-bs-toggle="modal" data-bs-target="#modal-review"><@message "review"/></button>
                      <#elseif dar.status == "REVIEWED" || (dar.status == "SUBMITTED" && !accessConfig.withReview)>
                        <button type="button" class="btn btn-success" data-bs-toggle="modal"
                                data-bs-target="#modal-approve"><@message "approve"/></button>
                        <#if accessConfig.withConditionalApproval>
                          <button type="button" class="btn btn-warning" data-bs-toggle="modal"
                                  data-bs-target="#modal-condition"><@message "conditionallyApprove"/></button>
                        </#if>
                        <button type="button" class="btn btn-danger" data-bs-toggle="modal"
                                data-bs-target="#modal-reject"><@message "reject"/></button>
                      </#if>
                    </#if>
                  </span>
                </#if>
                <#if formConfig.readOnly>
                <span class="float-end <#if permissions?seq_contains("EDIT_STATUS")>border-end me-2 pe-2</#if>">
                  <#if diffs??>
                    <button type="button" class="btn btn-outline-info" data-bs-toggle="modal"
                            data-bs-target="#modal-diff"><i class="fa-solid fa-code-branch"></i> <@message "form-diff"/></button>
                  </#if>
                  <#if isAdministrator || isDAO>
                    <div class="btn-group">
                      <button type="button" class="btn btn-secondary dropdown-toggle" data-bs-toggle="dropdown" aria-haspopup="true" aria-expanded="false">
                        <i class="fa-solid fa-download"></i> <@message "download"/>
                      </button>
                      <div class="dropdown-menu dropdown-menu-end">
                        <#if accessConfig.downloadPdf>
                          <a class="dropdown-item" href="${contextPath}/ws/data-access-request/${dar.id}/_pdf?lang=${.lang}">
                            <i class="fa-solid fa-file-pdf"></i> <@message "form"/>
                          </a>
                        <#else>
                          <a class="dropdown-item" href="${contextPath}/ws/data-access-request/${dar.id}/_word?lang=${.lang}">
                            <i class="fa-solid fa-file-word"></i> <@message "form"/>
                          </a>
                        </#if>
                        <#if hasFiles>
                          <a class="dropdown-item" href="${contextPath}/ws/data-access-request/${dar.id}/files/_download">
                            <i class="fa-solid fa-file-zipper"></i> <@message "files"/>
                          </a>
                        </#if>
                      </div>
                    </div>
                    <#if !accessConfig.downloadPdf>
                      <a href="#" onclick="window.print()" class="btn btn-secondary">
                        <i class="fa-solid fa-print"></i> <@message "global.print"/>
                      </a>
                    </#if>
                  <#else>
                    <#if accessConfig.downloadPdf>
                      <a href="${contextPath}/ws/data-access-request/${dar.id}/_pdf?lang=${.lang}" class="btn btn-secondary">
                        <i class="fa-solid fa-file-pdf"></i> <@message "download"/>
                      </a>
                    <#else>
                      <a href="#" onclick="window.print()" class="btn btn-secondary">
                        <i class="fa-solid fa-print"></i> <@message "global.print"/>
                      </a>
                    </#if>
                  </#if>
                </span>
                </#if>
              </div>
            </div>
            <div class="card-body">
              <div class="d-none d-print-block">
                <@dataAccessFormPrintHeader form=dar type="data-access-request"/>
              </div>
              <div id="data-access-form" class="mica-json-form"></div>
              <div class="d-none d-print-block">
                <@dataAccessFormPrintFooter form=dar/>
              </div>
            </div>
            <#if permissions?seq_contains("EDIT") && !formConfig.readOnly>
              <div class="card-footer">
                <span class="float-end">
                  <a class="btn btn-primary" href="#" onclick="MicaDataAccessForm.save('${dar.id}'); return false;"><@message "save"/></a>
                  <a class="btn btn-secondary" href="${dar.id}"><@message "cancel"/></a>
                </span>
              </div>
            </#if>
          </div>

          <!-- Submission diffs modal -->
          <#if diffs??>
            <@diffsModal/>
          </#if>

          <!-- Confirm submission modal -->
          <div class="modal fade" id="modal-submit">
            <div class="modal-dialog">
              <div class="modal-content">
                <div class="modal-header">
                  <h4 class="modal-title"><@message "confirm-submission-title"/></h4>
                  <button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Close">

                  </button>
                </div>
                <div class="modal-body">
                  <p><@message "confirm-submission-text"/></p>
                </div>
                <div class="modal-footer justify-content-between">
                  <button type="button" class="btn btn-secondary" data-bs-dismiss="modal"><@message "cancel"/></button>
                  <button type="button" class="btn btn-primary" data-bs-dismiss="modal"
                          onclick="MicaDataAccessForm.submit('${dar.id}')"><@message "confirm"/></button>
                </div>
              </div>
              <!-- /.modal-content -->
            </div>
            <!-- /.modal-dialog -->
          </div>
          <!-- /.modal -->

          <!-- Confirm reopen modal -->
          <div class="modal fade" id="modal-reopen">
            <div class="modal-dialog">
              <div class="modal-content">
                <div class="modal-header">
                  <h4 class="modal-title"><@message "confirm-reopen-title"/></h4>
                  <button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Close">

                  </button>
                </div>
                <div class="modal-body">
                  <p><@message "confirm-reopen-text"/></p>
                </div>
                <div class="modal-footer justify-content-between">
                  <button type="button" class="btn btn-secondary" data-bs-dismiss="modal"><@message "cancel"/></button>
                  <button type="button" class="btn btn-primary" data-bs-dismiss="modal"
                          onclick="DataAccessService.reopen('${dar.id}')"><@message "confirm"/></button>
                </div>
              </div>
              <!-- /.modal-content -->
            </div>
            <!-- /.modal-dialog -->
          </div>
          <!-- /.modal -->

          <!-- Confirm review modal -->
          <div class="modal fade" id="modal-review">
            <div class="modal-dialog">
              <div class="modal-content">
                <div class="modal-header">
                  <h4 class="modal-title"><@message "confirm-review-title"/></h4>
                  <button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Close">

                  </button>
                </div>
                <div class="modal-body">
                  <p><@message "confirm-review-text"/></p>
                </div>
                <div class="modal-footer justify-content-between">
                  <button type="button" class="btn btn-secondary" data-bs-dismiss="modal"><@message "cancel"/></button>
                  <button type="button" class="btn btn-primary" data-bs-dismiss="modal"
                          onclick="DataAccessService.review('${dar.id}')"><@message "confirm"/></button>
                </div>
              </div>
              <!-- /.modal-content -->
            </div>
            <!-- /.modal-dialog -->
          </div>
          <!-- /.modal -->

          <!-- Confirm approval modal -->
          <div class="modal fade" id="modal-approve">
            <div class="modal-dialog">
              <div class="modal-content">
                <div class="modal-header">
                  <h4 class="modal-title"><@message "confirm-approval-title"/></h4>
                  <button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Close">

                  </button>
                </div>
                <div class="modal-body">
                  <p><@message "confirm-approval-text"/></p>
                </div>
                <div class="modal-footer justify-content-between">
                  <button type="button" class="btn btn-secondary" data-bs-dismiss="modal"><@message "cancel"/></button>
                  <button type="button" class="btn btn-primary" data-bs-dismiss="modal"
                          onclick="DataAccessService.approve('${dar.id}')"><@message "confirm"/></button>
                </div>
              </div>
              <!-- /.modal-content -->
            </div>
            <!-- /.modal-dialog -->
          </div>
          <!-- /.modal -->

          <!-- Confirm conditional approval modal -->
          <div class="modal fade" id="modal-condition">
            <div class="modal-dialog">
              <div class="modal-content">
                <div class="modal-header">
                  <h4 class="modal-title"><@message "confirm-conditional-approval-title"/></h4>
                  <button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Close">

                  </button>
                </div>
                <div class="modal-body">
                  <p><@message "confirm-conditional-approval-text"/></p>
                </div>
                <div class="modal-footer justify-content-between">
                  <button type="button" class="btn btn-secondary" data-bs-dismiss="modal"><@message "cancel"/></button>
                  <button type="button" class="btn btn-primary" data-bs-dismiss="modal"
                          onclick="DataAccessService.conditionally('${dar.id}')"><@message "confirm"/></button>
                </div>
              </div>
              <!-- /.modal-content -->
            </div>
            <!-- /.modal-dialog -->
          </div>
          <!-- /.modal -->

          <!-- Confirm rejection modal -->
          <div class="modal fade" id="modal-reject">
            <div class="modal-dialog">
              <div class="modal-content">
                <div class="modal-header">
                  <h4 class="modal-title"><@message "confirm-rejection-title"/></h4>
                  <button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Close">

                  </button>
                </div>
                <div class="modal-body">
                  <p><@message "confirm-rejection-text"/></p>
                </div>
                <div class="modal-footer justify-content-between">
                  <button type="button" class="btn btn-secondary" data-bs-dismiss="modal"><@message "cancel"/></button>
                  <button type="button" class="btn btn-primary" data-bs-dismiss="modal"
                          onclick="DataAccessService.reject('${dar.id}')"><@message "confirm"/></button>
                </div>
              </div>
              <!-- /.modal-content -->
            </div>
            <!-- /.modal-dialog -->
          </div>
          <!-- /.modal -->

          <!-- Confirm cancel approval modal -->
          <div class="modal fade" id="modal-cancel-approve">
            <div class="modal-dialog">
              <div class="modal-content">
                <div class="modal-header">
                  <h4 class="modal-title"><@message "confirm-cancel-approval-title"/></h4>
                  <button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Close">

                  </button>
                </div>
                <div class="modal-body">
                  <p><@message "confirm-cancel-approval-text"/></p>
                </div>
                <div class="modal-footer justify-content-between">
                  <button type="button" class="btn btn-secondary" data-bs-dismiss="modal"><@message "cancel"/></button>
                    <#if accessConfig.withReview>
                      <button type="button" class="btn btn-primary" data-bs-dismiss="modal"
                              onclick="DataAccessService.review('${dar.id}')"><@message "confirm"/></button>
                    <#else>
                      <button type="button" class="btn btn-primary" data-bs-dismiss="modal"
                              onclick="DataAccessService.submit('${dar.id}')"><@message "confirm"/></button>
                    </#if>
                </div>
              </div>
              <!-- /.modal-content -->
            </div>
            <!-- /.modal-dialog -->
          </div>
          <!-- /.modal -->

          <!-- Confirm cancel rejection modal -->
          <div class="modal fade" id="modal-cancel-reject">
            <div class="modal-dialog">
              <div class="modal-content">
                <div class="modal-header">
                  <h4 class="modal-title"><@message "confirm-cancel-rejection-title"/></h4>
                  <button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Close">

                  </button>
                </div>
                <div class="modal-body">
                  <p><@message "confirm-cancel-rejection-text"/></p>
                </div>
                <div class="modal-footer justify-content-between">
                  <button type="button" class="btn btn-secondary" data-bs-dismiss="modal"><@message "cancel"/></button>
                    <#if accessConfig.withReview>
                      <button type="button" class="btn btn-primary" data-bs-dismiss="modal"
                              onclick="DataAccessService.review('${dar.id}')"><@message "confirm"/></button>
                    <#else>
                      <button type="button" class="btn btn-primary" data-bs-dismiss="modal"
                              onclick="DataAccessService.submit('${dar.id}')"><@message "confirm"/></button>
                    </#if>
                </div>
              </div>
              <!-- /.modal-content -->
            </div>
            <!-- /.modal-dialog -->
          </div>
          <!-- /.modal -->
        </div>

        <#if dataAccessInstructionsEnabled || (dar.variablesSet?? || variablesEnabled)>
          <div class="col-sm-12 col-lg-4 d-print-none">

            <#if dar.variablesSet?? || variablesEnabled>
              <div class="card card-primary card-outline">
                <div class="card-header">
                  <h3 class="card-title"><@message "variables"/></h3>
                </div>
                <div class="card-body">
                  <#if dar.variablesSet??>
                    <a class="btn btn-info" href="${contextPath}/list/${dar.variablesSet.id}">
                      <i class="fa-regular fa-list-alt"></i>
                      <span><@message "list-linked-variables"/></span>
                      <span class="badge text-bg-light">${dar.variablesSet.identifiers?size}</span>
                    </a>
                    <#if permissions?seq_contains("EDIT")>
                      <a class="ms-3" href="javascript:void(0)" onclick="DataAccessService.unlinkVariables('${dar.id}')">
                        <i class="fa-solid fa-unlink"></i> <@message "unlink-variables"/>
                      </a>
                    </#if>
                  <#elseif variablesEnabled && permissions?seq_contains("EDIT")>
                    <a class="btn btn-primary" href="javascript:void(0)" onclick="DataAccessService.linkVariables('${dar.id}')">
                      <i class="fa-solid fa-link"></i> <@message "link-cart-variables"/> <i class="fa-solid fa-shopping-cart fa-xs"></i>
                    </a>
                  <#else>
                      <span><@message "no-linked-variables"/></span>
                  </#if>
                </div>
              </div>
            </#if>

            <#if dataAccessInstructionsEnabled>
              <div class="card card-info card-outline">
                <div class="card-header">
                  <h3 class="card-title"><@message "instructions"/></h3>
                </div>
                <div class="card-body">
                    <@dataAccessFormHelp dar=dar/>
                </div>
              </div>
            </#if>

          </div>
        </#if>

      </div>

      </div><!-- /.container-fluid -->
    </section>
    <!-- /.content -->
  </div>
  <!-- /.content-wrapper -->

  <#include "libs/footer.ftl">

  <!-- Control Sidebar -->
  <aside class="control-sidebar control-sidebar-dark">
    <!-- Control sidebar content goes here -->
  </aside>
  <!-- /.control-sidebar -->
</div>
<!-- ./wrapper -->

<#include "libs/scripts.ftl">
<#include "libs/data-access-scripts.ftl">
<script>
    $(function () {
        $('#form-menu').addClass('active');//.attr('href', '#');
    });
</script>
<#include "libs/data-access-form-scripts.ftl">

</body>
</html>
