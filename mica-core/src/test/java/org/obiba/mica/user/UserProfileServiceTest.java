/*
 * Copyright (c) 2026 OBiBa. All rights reserved.
 *
 * This program and the accompanying materials
 * are made available under the terms of the GNU Public License v3.0.
 *
 * You should have received a copy of the GNU General Public License
 * along with this program.  If not, see <http://www.gnu.org/licenses/>.
 */

package org.obiba.mica.user;

import java.util.List;
import java.util.Map;

import jakarta.ws.rs.ForbiddenException;
import org.junit.jupiter.api.Test;
import org.mockito.Mockito;
import org.obiba.mica.micaConfig.domain.MicaConfig;
import org.obiba.mica.micaConfig.service.MicaConfigService;
import org.obiba.shiro.realm.ObibaRealm.Subject;

import org.springframework.test.util.ReflectionTestUtils;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

public class UserProfileServiceTest {

  private final UserProfileService userProfileService = new UserProfileService();

  /**
   * Profile of an invited collaborator without account: the username is the email typed by the inviter (#4742).
   * Values are raw, the templates escape them when printed (auto-escaping).
   */
  @Test
  public void test_asMap_username_full_name_is_raw() {
    Subject profile = new Subject();
    profile.setUsername("<img src=x onerror=alert(1)>@x.org");

    Map<String, Object> map = userProfileService.asMap(profile);

    assertThat(map.get("fullName")).isEqualTo("<img src=x onerror=alert(1)>@x.org");
    assertThat(map.get("username")).isEqualTo("<img src=x onerror=alert(1)>@x.org");
  }

  @Test
  public void test_asMap_username_full_name_without_last_name() {
    Subject profile = new Subject();
    profile.setUsername("<b>bob</b>");
    profile.setAttributes(List.of(Map.of("key", "firstName", "value", "Bob")));

    assertThat(userProfileService.asMap(profile).get("fullName")).isEqualTo("Bob <b>bob</b>");
  }

  @Test
  public void test_asMap_username_full_name_without_names() {
    Subject profile = new Subject();
    profile.setUsername("<b>bob</b>");
    profile.setAttributes(List.of(Map.of("key", "email", "value", "bob@example.org")));

    assertThat(userProfileService.asMap(profile).get("fullName")).isEqualTo("<b>bob</b>");
  }

  @Test
  public void test_asMap_last_name_replaces_username() {
    Subject profile = new Subject();
    profile.setUsername("<b>bob</b>");
    profile.setAttributes(List.of(Map.of("key", "lastName", "value", "Smith")));

    assertThat(userProfileService.asMap(profile).get("fullName")).isEqualTo("Smith");
  }

  @Test
  public void test_asMap_full_name_and_attributes_are_raw() {
    Subject profile = new Subject();
    profile.setUsername("bob");
    profile.setAttributes(List.of(
      Map.of("key", "firstName", "value", "Tom & Jerry"),
      Map.of("key", "lastName", "value", "O'Brien")));

    Map<String, Object> map = userProfileService.asMap(profile);

    assertThat(map.get("fullName")).isEqualTo("Tom & Jerry O'Brien");
    assertThat(((Map<?, ?>) map.get("attributes")).get("firstName")).isEqualTo("Tom & Jerry");
  }

  @Test
  public void test_asMap_plain_username_is_unchanged() {
    Subject profile = new Subject();
    profile.setUsername("bob.smith-1_a");

    assertThat(userProfileService.asMap(profile).get("fullName")).isEqualTo("bob.smith-1_a");
  }

  /**
   * The username becomes a path segment of the Agate request: the values that the encoding does not neutralize are
   * rejected before any request (Agate is not configured here, a request would fail).
   */
  @Test
  public void test_userHas_rejects_unsafe_usernames() {
    for (String username : List.of("", " ", ".", "..", "a;b")) {
      assertThat(userProfileService.userHas(username, "mica-external-editor")).as(username).isFalse();
    }
  }

  /**
   * "/", "?", "#", "%", "\" and control characters are escaped by the path segment encoding.
   */
  @Test
  public void test_isSafePathSegment() {
    for (String username : List.of("bob", "bob@example.org", "../admin", "a/b", "a\\b", "a?b", "a#b", "a%2Fb", "a b")) {
      assertThat(UserProfileService.isSafePathSegment(username)).as(username).isTrue();
    }
    for (String username : new String[] { null, "", " ", ".", "..", "a;b" }) {
      assertThat(UserProfileService.isSafePathSegment(username)).as(String.valueOf(username)).isFalse();
    }
  }

  /**
   * The caller cannot choose the groups nor the application: Agate trusts both from Mica.
   */
  @Test
  public void test_toJoinForm_ignores_caller_group_and_application() {
    Map<String, Object> params = new java.util.LinkedHashMap<>();
    params.put("email", "eve@example.org");
    params.put("group", "mica-administrator");
    params.put("application", "opal");

    assertThat(UserProfileService.toJoinForm(List.of("mica-user"), params))
      .isEqualTo("group=mica-user&email=eve%40example.org");
  }

  /**
   * A field name cannot smuggle another field.
   */
  @Test
  public void test_toJoinForm_encodes_field_names() {
    Map<String, Object> params = new java.util.LinkedHashMap<>();
    params.put("x&group", "mica-administrator");
    params.put("x=1&group", "y");

    String form = UserProfileService.toJoinForm(List.of(), params);

    assertThat(form).isEqualTo("x%26group=mica-administrator&x%3D1%26group=y");
    assertThat(form.split("&")).noneMatch(field -> field.startsWith("group="));
  }

  @Test
  public void test_toJoinForm_keeps_attributes_and_renames_recaptcha() {
    Map<String, Object> params = new java.util.LinkedHashMap<>();
    params.put("username", "eve");
    params.put("realm", "oidc-realm");
    params.put("institution", "A & B");
    params.put("g-recaptcha-response", "token");
    params.put("empty", "");
    params.put("none", null);

    assertThat(UserProfileService.toJoinForm(List.of("mica-user", "mica-reader"), params))
      .isEqualTo("group=mica-user&group=mica-reader&username=eve&realm=oidc-realm&institution=A+%26+B&reCaptchaResponse=token");
  }

  /**
   * Switching sign-up off must refuse the request, not only hide the page.
   */
  @Test
  public void test_createUser_refused_when_signup_disabled() {
    MicaConfig config = new MicaConfig();
    config.setSignupEnabled(false);
    MicaConfigService micaConfigService = Mockito.mock(MicaConfigService.class);
    Mockito.when(micaConfigService.getConfig()).thenReturn(config);
    UserProfileService service = new UserProfileService();
    ReflectionTestUtils.setField(service, "micaConfigService", micaConfigService);

    assertThatThrownBy(() -> service.createUser(Map.of("email", "eve@example.org")))
      .isInstanceOf(ForbiddenException.class);
  }

}
