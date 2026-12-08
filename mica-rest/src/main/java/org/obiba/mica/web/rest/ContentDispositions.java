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

import java.nio.charset.StandardCharsets;

import org.springframework.http.ContentDisposition;

/**
 * Content-Disposition header values for a file name, which can have any character. The name is given both as
 * filename*, UTF-8 encoded (RFC 6266), and as filename, quoted, for clients that do not read filename*.
 */
public final class ContentDispositions {

  private ContentDispositions() {
  }

  public static String attachment(String filename) {
    return ContentDisposition.attachment().filename(filename, StandardCharsets.UTF_8).build().toString();
  }

  public static String inline(String filename) {
    return ContentDisposition.inline().filename(filename, StandardCharsets.UTF_8).build().toString();
  }
}
