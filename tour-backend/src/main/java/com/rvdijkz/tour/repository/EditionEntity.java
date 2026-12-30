package com.rvdijkz.tour.repository;

import com.rvdijkz.tour.domain.Edition;
import jakarta.persistence.CollectionTable;
import jakarta.persistence.Column;
import jakarta.persistence.ElementCollection;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.HashSet;
import java.util.Set;
import java.util.UUID;

@Entity
@Table(name = "edition")
class EditionEntity {

    @Id
    private UUID id;

    @Column(name = "edition_year", nullable = false)
    private int year;

    private Instant entryDeadline;

    private Instant firstClosedAt;

    @Column(nullable = false)
    private int reserveBudget;

    @Column(name = "position11_nationality", nullable = false)
    private String position11Nationality;

    @ElementCollection
    @CollectionTable(name = "edition_double_points_stage", joinColumns = @JoinColumn(name = "edition_id"))
    @Column(name = "stage_number")
    private Set<Integer> doublePointsStages = new HashSet<>();

    protected EditionEntity() {
    }

    static EditionEntity from(Edition edition) {
        EditionEntity entity = new EditionEntity();
        entity.id = edition.id();
        entity.year = edition.year();
        entity.entryDeadline = edition.entryDeadline();
        entity.firstClosedAt = edition.firstClosedAt();
        entity.reserveBudget = edition.reserveBudget();
        entity.position11Nationality = edition.position11Nationality();
        entity.doublePointsStages = new HashSet<>(edition.doublePointsStages());
        return entity;
    }

    Edition toDomain() {
        return new Edition(id, year, entryDeadline, firstClosedAt, reserveBudget,
            position11Nationality, doublePointsStages);
    }
}
