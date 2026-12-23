/*
 * Copyright (c) 2026 OBiBa. All rights reserved.
 *
 * This program and the accompanying materials
 * are made available under the terms of the GNU Public License v3.0.
 *
 * You should have received a copy of the GNU General Public License
 * along with this program.  If not, see <http://www.gnu.org/licenses/>.
 */

package org.obiba.mica.study.rest;

import java.io.ByteArrayOutputStream;

import org.apache.shiro.authz.AuthorizationException;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.obiba.mica.security.service.SubjectAclService;
import org.obiba.mica.study.service.HarmonizationStudyService;
import org.obiba.mica.study.service.IndividualStudyService;
import org.springframework.test.util.ReflectionTestUtils;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

/**
 * Exporting a draft study requires the permission to view it.
 */
@ExtendWith(MockitoExtension.class)
public class DraftStudyExportTest {

  private static final String ID = "s1";

  @Mock
  private SubjectAclService subjectAclService;

  @Mock
  private IndividualStudyService individualStudyService;

  @Mock
  private HarmonizationStudyService harmonizationStudyService;

  private final DraftIndividualStudyResource individualStudy = new DraftIndividualStudyResource();

  private final DraftHarmonizationStudyResource harmonizationStudy = new DraftHarmonizationStudyResource();

  @BeforeEach
  public void setUp() {
    ReflectionTestUtils.setField(individualStudy, "subjectAclService", subjectAclService);
    ReflectionTestUtils.setField(individualStudy, "individualStudyService", individualStudyService);
    individualStudy.setId(ID);
    ReflectionTestUtils.setField(harmonizationStudy, "subjectAclService", subjectAclService);
    ReflectionTestUtils.setField(harmonizationStudy, "studyService", harmonizationStudyService);
    harmonizationStudy.setId(ID);
  }

  @Test
  public void individual_study_export_is_refused_without_view_permission() {
    doThrow(new AuthorizationException()).when(subjectAclService)
      .checkPermission("/draft/individual-study", "VIEW", ID, null);

    assertThatThrownBy(individualStudy::exportAsCsv).isInstanceOf(AuthorizationException.class);
    verifyNoInteractions(individualStudyService);
  }

  @Test
  public void harmonization_study_export_is_refused_without_view_permission() {
    doThrow(new AuthorizationException()).when(subjectAclService)
      .checkPermission("/draft/harmonization-study", "VIEW", ID, null);

    assertThatThrownBy(harmonizationStudy::exportAsCsv).isInstanceOf(AuthorizationException.class);
    verifyNoInteractions(harmonizationStudyService);
  }

  @Test
  public void individual_study_export_with_view_permission() throws Exception {
    when(individualStudyService.writeCsv(ID)).thenReturn(new ByteArrayOutputStream());

    assertThat(individualStudy.exportAsCsv().getStatus()).isEqualTo(200);
  }

  @Test
  public void harmonization_study_export_with_view_permission() throws Exception {
    when(harmonizationStudyService.writeCsv(ID)).thenReturn(new ByteArrayOutputStream());

    assertThat(harmonizationStudy.exportAsCsv().getStatus()).isEqualTo(200);
  }
}
