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

import java.net.URI;
import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import java.util.Arrays;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.Spy;
import org.mockito.junit.jupiter.MockitoExtension;
import org.obiba.mica.core.service.AgateServerConfigService;
import org.obiba.mica.micaConfig.domain.MicaConfig;
import org.obiba.mica.micaConfig.service.MicaConfigService;
import org.obiba.mica.security.service.MicaGroupsToRolesMapper;
import org.springframework.core.env.StandardEnvironment;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpMethod;
import org.springframework.http.ResponseEntity;
import org.springframework.web.client.RestTemplate;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.atLeastOnce;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/**
 * The sign-up request is anonymous but it is sent to Agate with the key of Mica, which allows setting the user groups:
 * these must be the configured ones only.
 */
@ExtendWith(MockitoExtension.class)
public class UserProfileServiceCreateUserTest {

  private static final String JOIN_URL = "http://localhost:8081/ws/users/_join";

  private final RestTemplate restTemplate = mock(RestTemplate.class);

  private final MicaConfig micaConfig = new MicaConfig();

  @Mock
  private AgateServerConfigService agateServerConfigService;

  @Mock
  private MicaConfigService micaConfigService;

  @Spy
  private MicaGroupsToRolesMapper groupsToRolesMapper = new MicaGroupsToRolesMapper(new StandardEnvironment());

  @InjectMocks
  private UserProfileService userProfileService = new UserProfileService() {
    @Override
    protected RestTemplate newRestTemplate() {
      return restTemplate;
    }
  };

  @BeforeEach
  public void setUp() {
    when(agateServerConfigService.getAgateUri()).thenReturn(URI.create("http://localhost:8081"));
    when(agateServerConfigService.buildToken()).thenReturn("mica:key");
    when(micaConfigService.getConfig()).thenReturn(micaConfig);
    when(restTemplate.exchange(eq(JOIN_URL), eq(HttpMethod.POST), any(HttpEntity.class), eq(String.class)))
      .thenReturn(ResponseEntity.created(URI.create("/ws/user/bob")).build());
  }

  @Test
  public void test_ordinary_sign_up() {
    List<String> sent = signUp(Map.of(
      "email", "bob+test@example.org",
      "firstname", "Zoé",
      "lastname", "Smith & Co",
      "password", "a=b&c%d",
      "locale", "fr",
      "realm", "keycloak",
      "g-recaptcha-response", "captcha"));

    assertThat(sent).containsExactlyInAnyOrder(
      "group=mica-user",
      "email=bob+test@example.org",
      "firstname=Zoé",
      "lastname=Smith & Co",
      "password=a=b&c%d",
      "locale=fr",
      "realm=keycloak",
      "reCaptchaResponse=captcha");
  }

  @Test
  public void test_custom_attributes_are_sent() {
    assertThat(signUp(Map.of("Nom de l'établissement", "McGill", "newsletter", true)))
      .containsExactlyInAnyOrder("group=mica-user", "Nom de l'établissement=McGill", "newsletter=true");
  }

  @Test
  public void test_configured_groups_are_sent() {
    micaConfig.setSignupGroups(List.of("mica-user", "R&D team"));

    assertThat(signUp(Map.of("email", "bob@example.org")))
      .containsExactlyInAnyOrder("group=mica-user", "group=R&D team", "email=bob@example.org");
  }

  @Test
  public void test_submitted_group_is_ignored() {
    assertThat(signUp(Map.of("email", "bob@example.org", "group", "mica-administrator")))
      .containsExactlyInAnyOrder("group=mica-user", "email=bob@example.org");
  }

  @Test
  public void test_submitted_group_list_is_ignored() {
    assertThat(signUp(Map.of("group", List.of("mica-administrator", "opal-administrator"))))
      .containsExactly("group=mica-user");
  }

  @Test
  public void test_submitted_application_is_ignored() {
    assertThat(signUp(Map.of("application", "opal"))).containsExactly("group=mica-user");
  }

  /**
   * Agate activates an account created with a password, without validating the email.
   */
  @Test
  public void test_submitted_password_is_ignored_when_sign_up_with_password_is_off() {
    micaConfig.setSignupWithPassword(false);

    assertThat(signUp(Map.of("email", "bob@example.org", "password", "password123")))
      .containsExactlyInAnyOrder("group=mica-user", "email=bob@example.org");
  }

  /**
   * Agate must see a single parameter having an odd name, not an additional group.
   */
  @Test
  public void test_group_cannot_be_injected_by_a_field_name() {
    for (String name : List.of("x&group", "&group", "x=1&group", "x=1&group=mica-administrator&y", "gr%6Fup", "%67roup")) {
      assertThat(toJoinBody(Map.of(name, "mica-administrator")).split("&")).as(name).hasSize(2);
      assertThat(signUp(Map.of(name, "mica-administrator"))).as(name)
        .containsExactly("group=mica-user", name + "=mica-administrator");
    }
  }

  @Test
  public void test_group_cannot_be_injected_by_a_field_value() {
    assertThat(signUp(Map.of("firstname", "Bob&group=mica-administrator")))
      .containsExactly("group=mica-user", "firstname=Bob&group=mica-administrator");
  }

  @Test
  public void test_empty_fields_are_not_sent() {
    Map<String, Object> params = new LinkedHashMap<>();
    params.put("email", "bob@example.org");
    params.put("firstname", "");
    params.put("lastname", null);

    assertThat(signUp(params)).containsExactly("group=mica-user", "email=bob@example.org");
  }

  /**
   * @return the decoded "name=value" parameters, as read by Agate
   */
  private List<String> signUp(Map<String, Object> params) {
    return Arrays.stream(toJoinBody(params).split("&"))
      .map(param -> URLDecoder.decode(param, StandardCharsets.UTF_8))
      .toList();
  }

  /**
   * @return the form body sent to Agate
   */
  @SuppressWarnings("unchecked")
  private String toJoinBody(Map<String, Object> params) {
    userProfileService.createUser(params);

    ArgumentCaptor<HttpEntity<String>> request = ArgumentCaptor.forClass(HttpEntity.class);
    verify(restTemplate, atLeastOnce())
      .exchange(eq(JOIN_URL), eq(HttpMethod.POST), request.capture(), eq(String.class));
    return request.getValue().getBody();
  }
}
