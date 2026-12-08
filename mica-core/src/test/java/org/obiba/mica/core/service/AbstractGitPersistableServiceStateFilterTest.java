/*
 * Copyright (c) 2026 OBiBa. All rights reserved.
 *
 * This program and the accompanying materials
 * are made available under the terms of the GNU Public License v3.0.
 *
 * You should have received a copy of the GNU General Public License
 * along with this program.  If not, see <http://www.gnu.org/licenses/>.
 */

package org.obiba.mica.core.service;

import java.util.List;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.obiba.mica.core.domain.EntityStateFilter;
import org.obiba.mica.core.repository.EntityStateRepository;
import org.obiba.mica.network.domain.NetworkState;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.CALLS_REAL_METHODS;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoMoreInteractions;
import static org.mockito.Mockito.when;

public class AbstractGitPersistableServiceStateFilterTest {

  private EntityStateRepository<NetworkState> repository;

  private AbstractGitPersistableService<NetworkState, ?> service;

  @BeforeEach
  @SuppressWarnings("unchecked")
  void setUp() {
    repository = mock(EntityStateRepository.class);
    service = mock(AbstractGitPersistableService.class, CALLS_REAL_METHODS);
    when(service.getEntityStateRepository()).thenReturn(repository);
  }

  private static NetworkState state(String id) {
    NetworkState state = new NetworkState();
    state.setId(id);
    return state;
  }

  @Test
  void not_published_lists_the_ids_without_a_published_tag() {
    when(repository.findAllNotPublishedIds()).thenReturn(List.of(state("a"), state("b")));

    assertThat(service.getIdsByStateFilter(EntityStateFilter.NOT_PUBLISHED)).containsExactly("a", "b");
    verify(repository).findAllNotPublishedIds();
    verifyNoMoreInteractions(repository);
  }

  @Test
  void published_lists_the_ids_with_a_published_tag() {
    when(repository.findAllPublishedIds()).thenReturn(List.of(state("c")));

    assertThat(service.getIdsByStateFilter(EntityStateFilter.PUBLISHED)).containsExactly("c");
    verify(repository).findAllPublishedIds();
    verifyNoMoreInteractions(repository);
  }

  @Test
  void all_lists_every_id() {
    when(repository.findAllExistingIds()).thenReturn(List.of(state("a"), state("c")));

    assertThat(service.getIdsByStateFilter(EntityStateFilter.ALL)).containsExactly("a", "c");
    verify(repository).findAllExistingIds();
    verifyNoMoreInteractions(repository);
  }
}
