package com.rvdijkz.tour.repository;

import com.rvdijkz.tour.domain.Classification;
import com.rvdijkz.tour.domain.EntryData;
import com.rvdijkz.tour.domain.EntryKind;
import com.rvdijkz.tour.domain.EntryVersion;
import com.rvdijkz.tour.domain.Prediction;
import com.rvdijkz.tour.domain.TeamPick;
import jakarta.persistence.CollectionTable;
import jakarta.persistence.Column;
import jakarta.persistence.ElementCollection;
import jakarta.persistence.Embeddable;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.HashSet;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;

@Entity
@Table(name = "entry_version")
class EntryVersionEntity {

    @Embeddable
    record TeamRow(@Column(name = "team_position") int position, UUID riderId) {
    }

    @Embeddable
    record PredictionRow(@Enumerated(EnumType.STRING) Classification classification, int place, UUID riderId) {
    }

    @Id
    private UUID id;

    private UUID editionId;

    private UUID playerId;

    @Enumerated(EnumType.STRING)
    private EntryKind kind;

    private String playerName;

    private String teamName;

    private Integer predictedFinisherCount;

    private Instant savedAt;

    @ElementCollection
    @CollectionTable(name = "entry_team_rider", joinColumns = @JoinColumn(name = "entry_version_id"))
    private Set<TeamRow> team = new HashSet<>();

    @ElementCollection
    @CollectionTable(name = "entry_prediction", joinColumns = @JoinColumn(name = "entry_version_id"))
    private Set<PredictionRow> predictions = new HashSet<>();

    protected EntryVersionEntity() {
    }

    static EntryVersionEntity from(EntryVersion version) {
        EntryData data = version.data();
        EntryVersionEntity entity = new EntryVersionEntity();
        entity.id = UUID.randomUUID();
        entity.editionId = version.editionId();
        entity.playerId = version.playerId();
        entity.kind = version.kind();
        entity.playerName = data.playerName();
        entity.teamName = data.teamName();
        entity.predictedFinisherCount = data.predictedFinisherCount();
        entity.savedAt = version.savedAt();
        entity.team = data.team().stream()
            .map(pick -> new TeamRow(pick.position(), pick.riderId()))
            .collect(Collectors.toSet());
        entity.predictions = data.predictions().stream()
            .map(row -> new PredictionRow(row.classification(), row.place(), row.riderId()))
            .collect(Collectors.toSet());
        return entity;
    }

    EntryVersion toDomain() {
        EntryData data = new EntryData(playerName, teamName, predictedFinisherCount,
            team.stream().map(row -> new TeamPick(row.position(), row.riderId())).toList(),
            predictions.stream()
                .map(row -> new Prediction(row.classification(), row.place(), row.riderId()))
                .toList());
        return new EntryVersion(editionId, playerId, kind, data, savedAt);
    }
}
