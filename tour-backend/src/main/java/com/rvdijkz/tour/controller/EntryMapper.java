package com.rvdijkz.tour.controller;

import com.rvdijkz.tour.api.model.Classification;
import com.rvdijkz.tour.api.model.FieldError;
import com.rvdijkz.tour.api.model.MyEntry;
import com.rvdijkz.tour.api.model.Participant;
import com.rvdijkz.tour.api.model.PlayerDetail;
import com.rvdijkz.tour.api.model.PredictedRider;
import com.rvdijkz.tour.api.model.PredictionSelection;
import com.rvdijkz.tour.api.model.PublicEntry;
import com.rvdijkz.tour.api.model.TeamMember;
import com.rvdijkz.tour.api.model.TeamSelection;
import com.rvdijkz.tour.domain.EntryData;
import com.rvdijkz.tour.domain.EntryVersion;
import com.rvdijkz.tour.domain.Prediction;
import com.rvdijkz.tour.domain.TeamPick;
import com.rvdijkz.tour.service.MyEntryView;
import com.rvdijkz.tour.service.ParticipantService.ParticipantEntry;
import com.rvdijkz.tour.service.StandingsService.PlayerScore;
import java.time.ZoneOffset;
import java.util.List;

final class EntryMapper {

    private EntryMapper() {
    }

    static EntryData toDomain(com.rvdijkz.tour.api.model.EntryData data) {
        return new EntryData(
            data.getPlayerName(),
            data.getTeamName(),
            data.getPredictedFinisherCount(),
            data.getTeam().stream()
                .map(pick -> new TeamPick(pick.getPosition(), pick.getRiderId()))
                .toList(),
            data.getPredictions().stream()
                .map(row -> new Prediction(
                    com.rvdijkz.tour.domain.Classification.valueOf(row.getClassification().name()),
                    row.getPlace(),
                    row.getRiderId()))
                .toList());
    }

    static MyEntry toApi(MyEntryView view) {
        MyEntry entry = new MyEntry()
            .editionId(view.editionId())
            .editable(view.editable())
            .unsubmittedChanges(view.unsubmittedChanges())
            .draftViolations(view.draftViolations().stream()
                .map(violation -> new FieldError().field(violation.field()).message(violation.message()))
                .toList());
        if (view.draft() != null) {
            entry.draft(toApi(view.draft().data()));
        }
        if (view.submitted() != null) {
            entry.submitted(toApi(view.submitted().data()))
                .submittedAt(view.submitted().savedAt().atOffset(ZoneOffset.UTC));
        }
        return entry;
    }

    static Participant toParticipant(EntryVersion version) {
        return new Participant()
            .playerId(version.playerId())
            .playerName(version.data().playerName())
            .teamName(version.data().teamName());
    }

    static PlayerDetail toDetail(ParticipantEntry participant, PlayerScore score) {
        EntryData data = participant.entry().data();
        List<TeamMember> team = data.team().stream()
            .map(pick -> new TeamMember()
                .position(pick.position())
                .rider(ApiMapper.toApi(participant.riders().get(pick.riderId()))))
            .toList();
        List<PredictedRider> predictions = data.predictions().stream()
            .map(row -> new PredictedRider()
                .classification(Classification.valueOf(row.classification().name()))
                .place(row.place())
                .rider(ApiMapper.toApi(participant.riders().get(row.riderId()))))
            .toList();
        return new PlayerDetail()
            .participant(toParticipant(participant.entry()))
            .entry(new PublicEntry()
                .predictedFinisherCount(data.predictedFinisherCount())
                .team(team)
                .predictions(predictions))
            .totalPoints(score.totalPoints())
            .rank(score.rank())
            .stages(score.stages().stream()
                .map(stage -> ResultMapper.toApi(stage, participant.riders()))
                .toList())
            .predictionPoints(score.predictions().stream()
                .map(prediction -> ResultMapper.toApi(prediction, participant.riders()))
                .toList());
    }

    private static com.rvdijkz.tour.api.model.EntryData toApi(EntryData data) {
        return new com.rvdijkz.tour.api.model.EntryData()
            .playerName(data.playerName())
            .teamName(data.teamName())
            .predictedFinisherCount(data.predictedFinisherCount())
            .team(data.team().stream()
                .map(pick -> new TeamSelection().position(pick.position()).riderId(pick.riderId()))
                .toList())
            .predictions(data.predictions().stream()
                .map(row -> new PredictionSelection()
                    .classification(Classification.valueOf(row.classification().name()))
                    .place(row.place())
                    .riderId(row.riderId()))
                .toList());
    }
}
