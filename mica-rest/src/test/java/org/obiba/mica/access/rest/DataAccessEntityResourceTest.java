package org.obiba.mica.access.rest;

import jakarta.ws.rs.ClientErrorException;
import org.junit.jupiter.api.Test;
import org.obiba.mica.access.domain.DataAccessEntity;
import org.obiba.mica.access.domain.DataAccessRequest;

import java.util.ArrayList;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class DataAccessEntityResourceTest {

  @Test
  void saveContent_refuses_a_content_changed_meanwhile_but_not_other_changes() {
    DataAccessRequest stored = (DataAccessRequest) DataAccessRequest.newBuilder().applicant("jane").build();
    stored.setContent("{\"a\":1}");
    String hash = DataAccessEntity.contentHash(stored.getContent());
    List<DataAccessRequest> saved = new ArrayList<>();

    // a status change or a log bumps the version, not the content: saved
    stored.setVersion(5L);
    DataAccessEntityResource.saveContent(() -> stored, saved::add, hash, "{\"a\":2}");
    assertThat(saved).hasSize(1);
    assertThat(stored.getContent()).isEqualTo("{\"a\":2}");

    // the content was saved since the hash was read: refused, nothing saved
    assertThatThrownBy(() -> DataAccessEntityResource.saveContent(() -> stored, saved::add, hash, "{\"a\":3}"))
      .isInstanceOf(ClientErrorException.class)
      .satisfies(e -> assertThat(((ClientErrorException) e).getResponse().getStatus()).isEqualTo(409));
    assertThat(saved).hasSize(1);

    // no hash (API clients, or the user chose to overwrite): saved
    DataAccessEntityResource.saveContent(() -> stored, saved::add, null, "{\"a\":3}");
    assertThat(stored.getContent()).isEqualTo("{\"a\":3}");
  }
}
