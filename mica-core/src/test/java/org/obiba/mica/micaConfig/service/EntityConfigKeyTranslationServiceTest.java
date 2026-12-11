/*
 * Copyright (c) 2026 OBiBa. All rights reserved.
 *
 * This program and the accompanying materials
 * are made available under the terms of the GNU Public License v3.0.
 *
 * You should have received a copy of the GNU General Public License
 * along with this program.  If not, see <http://www.gnu.org/licenses/>.
 */

package org.obiba.mica.micaConfig.service;

import java.nio.charset.StandardCharsets;
import java.util.Arrays;
import java.util.Optional;

import org.junit.jupiter.api.Test;
import org.obiba.mica.core.support.RegexHashMap;
import org.obiba.mica.micaConfig.domain.StudyConfig;
import org.springframework.core.io.ClassPathResource;

import static org.hamcrest.MatcherAssert.assertThat;
import static org.hamcrest.core.Is.is;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

public class EntityConfigKeyTranslationServiceTest {

  @Test
  public void labels_of_the_study_form_fields() throws Exception {
    MicaConfigService micaConfigService = mock(MicaConfigService.class);
    when(micaConfigService.getLocales()).thenReturn(Arrays.asList("en", "fr"));
    when(micaConfigService.getTranslations("en", false)).thenReturn("{}");

    StudyConfig config = new StudyConfig();
    config.setSchema(read("config/study-form/collection-schema.json").replace("\"properties\": {", "\"properties\": {\"_objectives\": {\"title\": \"t(study.objectives)\", \"type\": \"object\"},"));
    config.setDefinition("{}");
    config.setTranslations("{\"en\": {\"website\": \"Website\", \"study.objectives\": \"Objectives\"}}");
    IndividualStudyConfigService studyConfigService = mock(IndividualStudyConfigService.class);
    when(studyConfigService.findComplete()).thenReturn(Optional.of(config));
    PopulationConfigService populationConfigService = mock(PopulationConfigService.class);
    when(populationConfigService.findComplete()).thenReturn(Optional.empty());
    DataCollectionEventConfigService dceConfigService = mock(DataCollectionEventConfigService.class);
    when(dceConfigService.findComplete()).thenReturn(Optional.empty());

    EntityConfigKeyTranslationService service = new EntityConfigKeyTranslationService(micaConfigService, dceConfigService,
      null, null, studyConfigService, null, populationConfigService, null, null, null, null, null, null);
    RegexHashMap map = service.getCompleteConfigTranslationMap("individual-study", "en");

    assertThat(map.get("model.website"), is("Website"));
    assertThat(map.get("objectives.en"), is("Objectives"));
  }

  private static String read(String path) throws Exception {
    return new String(new ClassPathResource(path).getInputStream().readAllBytes(), StandardCharsets.UTF_8);
  }
}
