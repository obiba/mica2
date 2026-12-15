package org.obiba.mica.web.controller;

import com.google.common.collect.Maps;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.ws.rs.BadRequestException;
import jakarta.ws.rs.ForbiddenException;
import jakarta.ws.rs.NotFoundException;
import org.apache.shiro.SecurityUtils;
import org.apache.shiro.authz.UnauthorizedException;
import org.obiba.mica.dataset.service.VariableSetService;
import org.obiba.mica.micaConfig.service.MicaConfigService;
import org.obiba.mica.network.service.NetworkSetService;
import org.obiba.mica.security.service.SubjectAclService;
import org.obiba.mica.study.service.StudySetService;
import org.obiba.mica.user.UserProfileService;
import org.obiba.mica.web.interceptor.SessionInterceptor;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.servlet.ModelAndView;
import org.springframework.web.util.UriUtils;

import jakarta.inject.Inject;
import java.util.Map;
import java.util.NoSuchElementException;

public class BaseController {

  @Inject
  protected MicaConfigService micaConfigService;

  @Inject
  protected SubjectAclService subjectAclService;

  @Inject
  private UserProfileService userProfileService;

  @Inject
  private VariableSetService variableSetService;

  @Inject
  private StudySetService studySetService;

  @Inject
  private NetworkSetService networkSetService;

  @ExceptionHandler({NotFoundException.class, NoSuchElementException.class})
  public ModelAndView notFoundError(HttpServletRequest request, Exception ex) {
    return makeErrorModelAndView(request, "404", ex.getMessage());
  }

  @ExceptionHandler({UnauthorizedException.class, ForbiddenException.class})
  public ModelAndView unauthorizedError(HttpServletRequest request, Exception ex) {
    // the exception message is an internal permission string, not for users: show the translated text
    return makeErrorModelAndView(request, "403", "http-403");
  }

  @ExceptionHandler({IllegalArgumentException.class, BadRequestException.class})
  public ModelAndView illegalArgumentError(HttpServletRequest request, Exception ex) {
    return makeErrorModelAndView(request, "400", ex.getMessage());
  }

  @ExceptionHandler(Exception.class)
  public ModelAndView anyError(HttpServletRequest request, Exception ex) {
    return makeErrorModelAndView(request, "500", ex.getMessage());
  }

  protected ModelAndView makeErrorModelAndView(HttpServletRequest request, String status, String message) {
    ModelAndView mv = new ModelAndView("error");
    mv.getModel().put("status", status);
    // raw: error.ftl escapes it when printed
    mv.getModel().put("msg", message);
    mv.getModel().put("contextPath", micaConfigService.getContextPath());
    mv.getModel().put("config", micaConfigService.getConfig());
    SessionInterceptor.populateUserEntries(request, mv, micaConfigService, userProfileService, variableSetService, studySetService, networkSetService, subjectAclService);
    return mv;
  }

  void checkAccess(String resource, String id) {
    subjectAclService.checkAccess(resource, id);
  }

  boolean isAccessible(String resource, String id) {
    return subjectAclService.isAccessible(resource, id);
  }

  void checkPermission(String resource, String action, String id) {
    subjectAclService.checkPermission(resource, action, id);
  }

  /**
   * Check the permission (action on a resource). If a key is provided and is valid, the permission check is by-passed.
   * If the provided key is not valid, permission check is applied.
   *
   * @param resource
   * @param action
   * @param id
   * @param shareKey
   */
  void checkPermission(String resource, String action, String id, String shareKey) {
    subjectAclService.checkPermission(resource, action, id, shareKey);
  }

  boolean isPermitted(String resource, String action, String id) {
    return subjectAclService.isPermitted(resource, action, id);
  }

  /**
   * Check whether the dataset contingency service is available and if it is (potentially) permitted.
   *
   * @return
   */
  boolean showDatasetContingencyLink() {
    return micaConfigService.getConfig().isContingencyEnabled() &&
      (!subjectAclService.hasDatasetContingencyPermissions() ||
        (!SecurityUtils.getSubject().isAuthenticated() || subjectAclService.isDatasetContingencyPermitted()));
  }

  Map<String, Object> newParameters() {
    return Maps.newHashMap();
  }

  /**
   * Get and clean lang identifier.
   *
   * @param locale   from cookie (dirty string)
   * @param language from query param
   *
   * @return cleaned lang identifier
   */
  protected String getLang(String locale, String language) {
    String lang = language == null ? locale : language;
    return lang == null ? "en" : lang.replaceAll("\"", "");
  }

  protected String encode(String path) {
    try {
      return UriUtils.encode(path, "UTF-8");
    } catch (Exception e) {
      return path;
    }
  }
}
