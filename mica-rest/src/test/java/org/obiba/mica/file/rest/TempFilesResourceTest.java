/*
 * Copyright (c) 2026 OBiBa. All rights reserved.
 *
 * This program and the accompanying materials
 * are made available under the terms of the GNU Public License v3.0.
 *
 * You should have received a copy of the GNU General Public License
 * along with this program.  If not, see <http://www.gnu.org/licenses/>.
 */

package org.obiba.mica.file.rest;

import java.io.ByteArrayInputStream;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;

import jakarta.ws.rs.BadRequestException;
import jakarta.ws.rs.core.UriBuilder;
import jakarta.ws.rs.core.UriInfo;
import org.glassfish.jersey.media.multipart.FormDataContentDisposition;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.obiba.mica.file.TempFile;
import org.obiba.mica.file.service.TempFileService;
import org.springframework.test.util.ReflectionTestUtils;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

/**
 * Uploaded file names are decoded as UTF-8 (#4810).
 */
@ExtendWith(MockitoExtension.class)
public class TempFilesResourceTest {

  private static final String ACCENTED_NAME = "Test_DAR_protocole_été_&_annexe.txt";

  @InjectMocks
  private TempFilesResource resource;

  @Mock
  private TempFileService tempFileService;

  @BeforeEach
  public void setUp() {
    ReflectionTestUtils.setField(resource, "filesExtensions", "txt, pdf");
  }

  /** what Jersey gives for a name sent as UTF-8 bytes */
  private static String asJerseyDecodes(String name) {
    return new String(name.getBytes(StandardCharsets.UTF_8), StandardCharsets.ISO_8859_1);
  }

  @Test
  public void decodeFileName_utf8DecodedAsIso_isDecodedAgain() {
    assertThat(asJerseyDecodes(ACCENTED_NAME)).isEqualTo("Test_DAR_protocole_Ã©tÃ©_&_annexe.txt");
    assertThat(TempFilesResource.decodeFileName(asJerseyDecodes(ACCENTED_NAME))).isEqualTo(ACCENTED_NAME);
    assertThat(TempFilesResource.decodeFileName(asJerseyDecodes("文件.pdf"))).isEqualTo("文件.pdf");
  }

  @Test
  public void decodeFileName_alreadyDecoded_isKept() {
    assertThat(TempFilesResource.decodeFileName("résumé_été.txt")).isEqualTo("résumé_été.txt");
    assertThat(TempFilesResource.decodeFileName("文件.pdf")).isEqualTo("文件.pdf");
  }

  @Test
  public void decodeFileName_ascii_isKept() {
    assertThat(TempFilesResource.decodeFileName("report_2026.pdf")).isEqualTo("report_2026.pdf");
    assertThat(TempFilesResource.decodeFileName(null)).isNull();
  }

  @Test
  public void upload_storesDecodedName() throws Exception {
    TempFile tempFile = new TempFile();
    tempFile.setId("tmp1");
    when(tempFileService.addTempFile(anyString(), any(InputStream.class))).thenReturn(tempFile);
    UriInfo uriInfo = mock(UriInfo.class);
    when(uriInfo.getBaseUriBuilder()).thenReturn(UriBuilder.fromUri("http://localhost/ws"));

    resource.upload(new ByteArrayInputStream(new byte[0]), disposition(asJerseyDecodes(ACCENTED_NAME)), uriInfo);

    verify(tempFileService).addTempFile(eq(ACCENTED_NAME), any(InputStream.class));
  }

  @Test
  public void upload_validatesExtensionOfDecodedName() {
    assertThatThrownBy(() -> resource.upload(new ByteArrayInputStream(new byte[0]),
      disposition(asJerseyDecodes("protocole_été.exe")), mock(UriInfo.class)))
      .isInstanceOf(BadRequestException.class);
    verifyNoInteractions(tempFileService);
  }

  private static FormDataContentDisposition disposition(String fileName) {
    return FormDataContentDisposition.name("file").fileName(fileName).build();
  }
}
