/*
 * Copyright (c) 2026 OBiBa. All rights reserved.
 *
 * This program and the accompanying materials
 * are made available under the terms of the GNU Public License v3.0.
 *
 * You should have received a copy of the GNU General Public License
 * along with this program.  If not, see <http://www.gnu.org/licenses/>.
 */

package org.obiba.mica.web.rest;

import org.junit.jupiter.api.Test;
import org.springframework.http.ContentDisposition;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * File names in download headers keep all their characters (#4810).
 */
public class ContentDispositionsTest {

  @Test
  public void attachment_accentedName_isUtf8Encoded() {
    assertThat(ContentDispositions.attachment("protocole_été.txt"))
      .startsWith("attachment; ")
      .contains("filename*=UTF-8''protocole_%C3%A9t%C3%A9.txt");
  }

  @Test
  public void attachment_nonLatin1Name_isUtf8EncodedWithAsciiFallback() {
    String header = ContentDispositions.attachment("文件.pdf");
    assertThat(header).contains("filename*=UTF-8''%E6%96%87%E4%BB%B6.pdf");
    assertThat(header).contains("filename=\"__.pdf\"");
  }

  @Test
  public void attachment_quoteInName_doesNotBreakHeader() {
    String name = "a \"quoted\" name.txt";
    assertThat(ContentDisposition.parse(ContentDispositions.attachment(name)).getFilename()).isEqualTo(name);
  }

  @Test
  public void attachment_parsesBackToSameName() {
    String name = "Test_DAR_protocole_été_&_annexe 文件.txt";
    ContentDisposition parsed = ContentDisposition.parse(ContentDispositions.attachment(name));
    assertThat(parsed.isAttachment()).isTrue();
    assertThat(parsed.getFilename()).isEqualTo(name);
  }

  @Test
  public void inline_isInlineWithEncodedName() {
    ContentDisposition parsed = ContentDisposition.parse(ContentDispositions.inline("résumé.pdf"));
    assertThat(parsed.isInline()).isTrue();
    assertThat(parsed.getFilename()).isEqualTo("résumé.pdf");
  }

  @Test
  public void attachment_asciiName_isPlain() {
    assertThat(ContentDispositions.attachment("report_2026.pdf"))
      .isEqualTo("attachment; filename=\"report_2026.pdf\"; filename*=UTF-8''report_2026.pdf");
  }
}
