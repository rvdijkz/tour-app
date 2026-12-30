package com.rvdijkz.tour.repository;

import com.rvdijkz.tour.domain.Rider;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.util.UUID;

@Entity
@Table(name = "rider")
class RiderEntity {

    @Id
    private UUID id;

    @Column(nullable = false)
    private UUID editionId;

    @Column(nullable = false)
    private String name;

    @Column(nullable = false)
    private int gameNumber;

    @Column(nullable = false)
    private int raceBibNumber;

    @Column(name = "rider_value", nullable = false)
    private int value;

    @Column(nullable = false)
    private String nationality;

    protected RiderEntity() {
    }

    static RiderEntity from(Rider rider) {
        RiderEntity entity = new RiderEntity();
        entity.id = rider.id();
        entity.editionId = rider.editionId();
        entity.name = rider.name();
        entity.gameNumber = rider.gameNumber();
        entity.raceBibNumber = rider.raceBibNumber();
        entity.value = rider.value();
        entity.nationality = rider.nationality();
        return entity;
    }

    Rider toDomain() {
        return new Rider(id, editionId, name, gameNumber, raceBibNumber, value, nationality);
    }
}
