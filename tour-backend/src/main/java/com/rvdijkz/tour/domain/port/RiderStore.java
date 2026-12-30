package com.rvdijkz.tour.domain.port;

import com.rvdijkz.tour.domain.Rider;
import java.util.List;
import java.util.UUID;

public interface RiderStore {

    List<Rider> findByEdition(UUID editionId);

    void replaceAll(UUID editionId, List<Rider> riders);
}
