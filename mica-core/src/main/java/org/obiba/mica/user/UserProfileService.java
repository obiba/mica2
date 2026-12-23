/*
 * Copyright (c) 2018 OBiBa. All rights reserved.
 *
 * This program and the accompanying materials
 * are made available under the terms of the GNU Public License v3.0.
 *
 * You should have received a copy of the GNU General Public License
 * along with this program.  If not, see <http://www.gnu.org/licenses/>.
 */

package org.obiba.mica.user;

import com.google.common.base.Strings;
import com.google.common.cache.Cache;
import com.google.common.cache.CacheBuilder;
import com.google.common.collect.Lists;
import com.google.common.collect.Maps;
import com.google.common.collect.Sets;
import org.apache.shiro.SecurityUtils;
import org.joda.time.format.DateTimeFormat;
import org.joda.time.format.DateTimeFormatter;
import org.obiba.mica.core.service.AgateRestService;
import org.obiba.mica.core.service.MailService;
import org.obiba.mica.micaConfig.domain.MicaConfig;
import org.obiba.mica.micaConfig.service.MicaConfigService;
import org.obiba.mica.security.service.MicaGroupsToRolesMapper;
import org.obiba.shiro.realm.ObibaRealm;
import org.obiba.shiro.realm.ObibaRealm.Subject;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.ResponseEntity;
import org.springframework.stereotype.Service;
import org.springframework.util.Assert;
import org.springframework.web.client.*;
import org.springframework.web.util.UriComponentsBuilder;

import jakarta.annotation.Nullable;
import jakarta.inject.Inject;
import jakarta.validation.constraints.NotNull;
import jakarta.ws.rs.ForbiddenException;
import java.io.UnsupportedEncodingException;
import java.net.URI;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.util.Arrays;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.TimeUnit;

@Service
public class UserProfileService extends AgateRestService {

  /**
   * Join form fields that only Mica sets.
   */
  private static final Set<String> RESERVED_JOIN_FIELDS = Set.of("group", "application");


  private static final Logger log = LoggerFactory.getLogger(UserProfileService.class);

  private static final DateTimeFormatter ISO_8601 = DateTimeFormat.forPattern("yyyy-MM-dd'T'HH:mm:ss.SSSZ");

  private static final String DEFAULT_CONTACT_NOTIFICATION_SUBJECT = "[${organization}] Contact";

  @Inject
  private MicaConfigService micaConfigService;

  @Inject
  private MailService mailService;

  @Inject
  private MicaGroupsToRolesMapper groupsToRolesMapper;

  private Cache<String, Subject> subjectCache = CacheBuilder.newBuilder()
    .maximumSize(1000)
    .expireAfterWrite(1, TimeUnit.MINUTES)
    .build();

  public synchronized Subject getProfile(@NotNull String username) {
    Assert.notNull(username, "Username cannot be null");
    Subject subject = getProfileInternal(getProfileServiceUrl(username));

    if (subject == null) {
      // return dummy Subject in case communication with Agate failed
      subject = new Subject();
      subject.setUsername(username);
    }

    return subject;
  }

  public synchronized Subject getProfile(@NotNull String username, boolean cached) {
    if (!cached) return getProfile(username);

    ObibaRealm.Subject profile = subjectCache.getIfPresent(username);
    if (profile == null) {
      profile = getProfile(username);
      subjectCache.put(username, profile);
    }
    return profile;
  }

  public synchronized Map<String, Object> getProfileMap(@NotNull String username, boolean cached) {
    return asMap(getProfile(username, cached));
  }

  public synchronized Subject getProfileByGroup(@NotNull String username, @Nullable String group) {
    Assert.notNull(username, "Username cannot be null");
    return getProfileInternal(getProfileServiceUrlByGroup(username, group));
  }

  public synchronized List<Subject> getProfilesByGroup(@Nullable String group) {
    List<Subject> subjects;
    try {
      URI profileServiceUrl = getProfileServiceUrlByGroup(null, group);
      subjects = Arrays.asList(executeQuery(profileServiceUrl, Subject[].class));
      subjects.forEach(s -> subjectCache.put(s.getUsername(), s));
    } catch (RestClientException e) {
      log.error("Agate connection failure: {}", e.getMessage());
      subjects = Lists.newArrayList();
    }

    return subjects;
  }

  public String getUserProfileTranslations(String locale) {

    URI serviceUrl = UriComponentsBuilder
      .fromUri(agateServerConfigService.getAgateUri())
      .path(DEFAULT_REST_PREFIX)
      .path("/users/i18n/" + locale + ".json")
      .build().encode().toUri();

    return executeQuery(serviceUrl, String.class);
  }

  public boolean currentUserIs(@NotNull String role) {
    org.apache.shiro.subject.Subject subject = SecurityUtils.getSubject();
    if (subject == null || subject.getPrincipal() == null) {
      return false;
    }

    String username = subject.getPrincipal().toString();

    if (username.equals("administrator")) {
      return true;
    }

    return userHas(username, role);
  }

  /**
   * Whether the user's groups in Agate map to the role. False when the user is unknown or Agate cannot be reached.
   *
   * @param username
   * @param role
   * @return
   */
  public boolean userHas(@NotNull String username, @NotNull String role) {
    if (username == null) return false;
    ObibaRealm.Subject profile = getProfile(username);
    return profile != null && profile.getGroups() != null
      && groupsToRolesMapper.toRoles(Sets.newHashSet(profile.getGroups())).contains(role);
  }

  public void createUser(Map<String, Object> params) {
    MicaConfig config = micaConfigService.getConfig();
    // hiding the sign-up page is not enough, the sign-up request must be refused too
    if (!config.isSignupEnabled()) throw new ForbiddenException("Sign-up is not enabled");
    // a password makes the account active without email validation, so it is not sent unless sign-up with password is on
    if (params != null && !config.isSignupWithPassword()) params = Maps.filterKeys(params, field -> !"password".equals(field));

    RestTemplate template = newRestTemplate();
    HttpHeaders headers = new HttpHeaders();
    headers.set(APPLICATION_AUTH_HEADER, getApplicationAuth());
    headers.set(HttpHeaders.CONTENT_TYPE, "application/x-www-form-urlencoded");

    // a signup group that is a role name stands for the groups granting that role
    String query = toJoinForm(groupsToRolesMapper.toGroups(config.getSignupGroups().toArray(String[]::new)), params);

    HttpEntity<String> entity = new HttpEntity<>(query, headers);
    try {
      ResponseEntity<String> response = template.exchange(getUsersJoinUrl(), HttpMethod.POST, entity, String.class);
      log.info(response.getHeaders().getLocation().toString());
    } catch (HttpClientErrorException e) {
      String message = e.getResponseBodyAsString();
      log.error("Client error on user creation: {}", message);
      throw e;
    } catch (HttpServerErrorException e) {
      String message = e.getResponseBodyAsString();
      log.error("Server error on user creation: {}", message);
      throw e;
    }
  }

  /**
   * The Agate join form: Mica's sign-up groups, then the caller's fields. The caller cannot choose the groups nor the
   * application (Agate trusts both from Mica), and names are encoded like values so a field cannot smuggle another.
   */
  static String toJoinForm(Iterable<String> signupGroups, Map<String, Object> params) {
    List<String> fields = Lists.newArrayList();
    for (String group : signupGroups) {
      fields.add("group=" + URLEncoder.encode(group, StandardCharsets.UTF_8));
    }
    if (params != null) {
      for (Map.Entry<String, Object> param : params.entrySet()) {
        String field = param.getKey();
        if (field == null || RESERVED_JOIN_FIELDS.contains(field) || param.getValue() == null) continue;
        String value = param.getValue().toString();
        if (Strings.isNullOrEmpty(value)) continue;
        if ("g-recaptcha-response".equals(field)) field = "reCaptchaResponse";
        fields.add(URLEncoder.encode(field, StandardCharsets.UTF_8) + "=" + URLEncoder.encode(value, StandardCharsets.UTF_8));
      }
    }
    return String.join("&", fields);
  }

  public void resetPassword(String username) {
    RestTemplate template = newRestTemplate();
    HttpHeaders headers = new HttpHeaders();
    headers.set(HttpHeaders.CONTENT_TYPE, "application/x-www-form-urlencoded");

    String query = "username=";
    try {
      query = query + URLEncoder.encode(username, "UTF-8");
    } catch (UnsupportedEncodingException e) {
      // ignore
    }
    HttpEntity<String> entity = new HttpEntity<>(query, headers);
    ResponseEntity<String> response = template.exchange(getUsersForgotPasswordUrl(), HttpMethod.POST, entity, String.class);
  }

  public Map<String, Object> asMap(@NotNull Subject profile) {
    Map<String, Object> params = Maps.newHashMap();
    // values are raw: templates escape them when printed (auto-escaping)
    String fullName = profile.getUsername();
    Map<String, Object> attributes = Maps.newHashMap();
    if (profile.getAttributes() != null) {
      profile.getAttributes().forEach(attr -> {
        String key = attr.get("key");
        Object value;
        if ("lastLogin".equals(key) || "createdDate".equals(key)) {
          try {
            attributes.put(key, ISO_8601.parseDateTime(attr.get("value")));
          } catch (Exception e) {
            // ignore
          }
        }
        else
          attributes.put(key, attr.get("value"));
      });
      fullName = attributes.getOrDefault("firstName", "") + (attributes.containsKey("firstName") ? " " : "") + attributes.getOrDefault("lastName", profile.getUsername());
    }
    params.put("username", profile.getUsername());
    params.put("fullName", fullName);
    params.put("groups", profile.getGroups());
    params.put("attributes", attributes);
    return params;
  }

  public void sendContactEmail(String name, String email, String subject, String message, String reCaptcha) {
    MicaConfig config = micaConfigService.getConfig();
    if (!config.isContactNotificationsEnabled()) return;

    Map<String, String> ctx = Maps.newHashMap();
    ctx.put("organization", config.getName());
    ctx.put("publicUrl", micaConfigService.getPublicUrl());
    ctx.put("contactName", name);
    ctx.put("contactEmail", email);
    ctx.put("contactSubject", subject);
    ctx.put("contactMessage", message);
    // reCAPTCHA is optional in Agate: only forward a response when there is one, otherwise Agate
    // would try to verify a missing captcha
    if (!Strings.isNullOrEmpty(reCaptcha)) ctx.put("reCaptcha", reCaptcha);

    // a contact group that is a role name stands for the groups granting that role
    String[] groups = groupsToRolesMapper.toGroups(config.getContactGroups().toArray(String[]::new)).toArray(String[]::new);
    mailService.sendEmailToGroups(mailService.getSubject(config.getContactNotificationsSubject(), ctx, DEFAULT_CONTACT_NOTIFICATION_SUBJECT),
      "contactUs", ctx, groups);
  }

  //
  // Private methods
  //

  private synchronized Subject getProfileInternal(URI serviceUrl) {
    if (serviceUrl == null) return null;
    try {
      return executeQuery(serviceUrl, Subject.class);
    } catch (RestClientException e) {
      log.error("Agate connection failure: {}", e.getMessage());
    }

    return null;
  }

  private <T> T executeQuery(URI serviceUrl, Class<T> returnType) {

    RestTemplate template = newRestTemplate();
    HttpHeaders headers = new HttpHeaders();
    headers.set(APPLICATION_AUTH_HEADER, getApplicationAuth());
    HttpEntity<String> entity = new HttpEntity<>(null, headers);
    ResponseEntity<T> response = template.exchange(serviceUrl, HttpMethod.GET, entity, returnType);

    return response.getBody();
  }

  private String getUsersJoinUrl() {
    return UriComponentsBuilder
      .fromUri(agateServerConfigService.getAgateUri())
      .path(DEFAULT_REST_PREFIX)
      .path("/users/_join")
      .build().toUriString();
  }

  private String getUsersForgotPasswordUrl() {
    return UriComponentsBuilder
      .fromUri(agateServerConfigService.getAgateUri())
      .path(DEFAULT_REST_PREFIX)
      .path("/users/_forgot_password")
      .build().toUriString();
  }

  /**
   * Whether the username can be a path segment of an Agate request: the encoding escapes "/", "?", "#", "%", etc. but
   * not the "." and ".." segments, nor ";" (Agate reads what follows as a matrix parameter), and a blank segment is
   * dropped from the path.
   */
  static boolean isSafePathSegment(String username) {
    return username != null && !username.isBlank() && !".".equals(username) && !"..".equals(username)
      && !username.contains(";");
  }

  /**
   * @return null when the username is not a safe path segment, which getProfileInternal treats as an unknown user
   */
  private URI getProfileServiceUrl(String username) {
    if (!isSafePathSegment(username)) return null;
    // encode the segments and pass a URI, so that RestTemplate does not re-parse the username as a template
    return UriComponentsBuilder
      .fromUri(agateServerConfigService.getAgateUri())
      .path(DEFAULT_REST_PREFIX)
      .pathSegment("tickets", "subject", username)
      .build().encode().toUri();
  }

  /**
   * @param username null for the users of the group, otherwise the user, null returned when not a safe path segment
   */
  private URI getProfileServiceUrlByGroup(String username, String group) {
    if (username != null && !isSafePathSegment(username)) return null;
    UriComponentsBuilder urlBuilder =
      UriComponentsBuilder.fromUri(agateServerConfigService.getAgateUri()).path(DEFAULT_REST_PREFIX);

    if (Strings.isNullOrEmpty(username)) {
      urlBuilder.path(String.format("/application/%s/users", getApplicationName()));
    } else {
      urlBuilder.pathSegment("application", getApplicationName(), "user", username);
    }

    if (!Strings.isNullOrEmpty(group)) {
      urlBuilder.queryParam("group", group);
    }

    return urlBuilder.build().encode().toUri();
  }
}
