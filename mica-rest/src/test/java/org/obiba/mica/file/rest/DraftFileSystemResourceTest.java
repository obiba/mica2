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

import org.apache.shiro.authz.AuthorizationException;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.obiba.mica.file.service.FileSystemService;
import org.obiba.mica.security.service.SubjectAclService;

import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;

/**
 * Renaming a draft file or folder requires the permission to edit it.
 */
@ExtendWith(MockitoExtension.class)
public class DraftFileSystemResourceTest {

  @Mock
  private SubjectAclService subjectAclService;

  @Mock
  private FileSystemService fileSystemService;

  @InjectMocks
  private DraftFileSystemResource resource;

  @Test
  public void rename_file_is_refused_without_edit_permission() {
    doThrow(new AuthorizationException()).when(subjectAclService)
      .checkPermission("/draft/file", "EDIT", "/study/s1/a.txt");

    assertThatThrownBy(() -> rename("study/s1/a.txt")).isInstanceOf(AuthorizationException.class);
    verifyNoInteractions(fileSystemService);
  }

  @Test
  public void rename_folder_is_refused_without_edit_permission() {
    doThrow(new AuthorizationException()).when(subjectAclService)
      .checkPermission("/draft/file", "EDIT", "/study/s1/docs");

    assertThatThrownBy(() -> rename("study/s1/docs/")).isInstanceOf(AuthorizationException.class);
    verifyNoInteractions(fileSystemService);
  }

  @Test
  public void rename_file_with_edit_permission() {
    rename("study/s1/a.txt");

    verify(subjectAclService).checkPermission("/draft/file", "EDIT", "/study/s1/a.txt");
    verify(fileSystemService).rename("/study/s1", "a.txt", "b.txt");
  }

  private void rename(String path) {
    resource.updateFile(path, null, null, "b.txt", null, null, null);
  }
}
