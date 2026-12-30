package com.rvdijkz.tour.controller;

import com.rvdijkz.tour.api.model.CalculationStatus;
import com.rvdijkz.tour.api.model.FinalResultsInput;
import com.rvdijkz.tour.api.model.PredictionPoints;
import com.rvdijkz.tour.api.model.RiderPoints;
import com.rvdijkz.tour.api.model.ScoringRule;
import com.rvdijkz.tour.api.model.StageHistory;
import com.rvdijkz.tour.api.model.StageInput;
import com.rvdijkz.tour.api.model.StageStatus;
import com.rvdijkz.tour.api.model.StandingRow;
import com.rvdijkz.tour.api.model.Standings;
import com.rvdijkz.tour.api.model.Substitution;
import com.rvdijkz.tour.domain.Classification;
import com.rvdijkz.tour.domain.FinalInput;
import com.rvdijkz.tour.domain.FinalResult;
import com.rvdijkz.tour.domain.PredictionScore;
import com.rvdijkz.tour.domain.Rider;
import com.rvdijkz.tour.domain.StageResult;
import com.rvdijkz.tour.service.StageStatusView;
import com.rvdijkz.tour.service.StandingsService.StageScore;
import java.util.List;
import java.util.Map;
import java.util.UUID;

final class ResultMapper {

    private ResultMapper() {
    }

    static com.rvdijkz.tour.domain.StageInput toDomain(StageInput input) {
        return new com.rvdijkz.tour.domain.StageInput(
            input.getFinishers(), input.getLastFinishers(), input.getYellowJersey(), input.getGreenJersey(),
            input.getPolkaDotJersey(), input.getWhiteJersey(), input.getMostCombative(), input.getWithdrawals());
    }

    static FinalInput toDomain(FinalResultsInput input) {
        return new FinalInput(Map.of(
            Classification.GENERAL, input.getGeneral(),
            Classification.POINTS, input.getPoints(),
            Classification.MOUNTAINS, input.getMountains()), input.getFinisherCount());
    }

    static StageInput toApi(StageResult result, Map<UUID, Rider> riders) {
        return new StageInput()
            .finishers(bibs(result.finishers(), riders))
            .lastFinishers(bibs(result.lastFinishers(), riders))
            .yellowJersey(bib(result.yellowJersey(), riders))
            .greenJersey(bib(result.greenJersey(), riders))
            .polkaDotJersey(bib(result.polkaDotJersey(), riders))
            .whiteJersey(bib(result.whiteJersey(), riders))
            .mostCombative(result.mostCombative() == null ? null : bib(result.mostCombative(), riders))
            .withdrawals(bibs(result.withdrawals(), riders));
    }

    static FinalResultsInput toApi(FinalResult result, Map<UUID, Rider> riders) {
        return new FinalResultsInput()
            .general(bibs(result.topFives().get(Classification.GENERAL), riders))
            .points(bibs(result.topFives().get(Classification.POINTS), riders))
            .mountains(bibs(result.topFives().get(Classification.MOUNTAINS), riders))
            .finisherCount(result.finisherCount());
    }

    static CalculationStatus toApi(com.rvdijkz.tour.domain.CalculationStatus status) {
        return status == null ? null : CalculationStatus.valueOf(status.name());
    }

    static StageStatus toApi(StageStatusView view) {
        return new StageStatus()
            .stageNumber(view.stageNumber())
            .doublePoints(view.doublePoints())
            .editable(view.editable())
            .status(toApi(view.status()));
    }

    static Standings toApi(UUID editionId, com.rvdijkz.tour.service.StandingsService.Standings standings) {
        return new Standings()
            .editionId(editionId)
            .throughStage(standings.throughStage())
            .finalStandings(standings.finalStandings())
            .rows(standings.rows().stream()
                .map(row -> new StandingRow()
                    .rank(row.rank())
                    .playerId(row.entry().playerId())
                    .playerName(row.entry().data().playerName())
                    .teamName(row.entry().data().teamName())
                    .points(row.points()))
                .toList());
    }

    static StageHistory toApi(StageScore stage, Map<UUID, Rider> riders) {
        return new StageHistory()
            .stageNumber(stage.stageNumber())
            .points(stage.points())
            .cumulativePoints(stage.cumulativePoints())
            .substitutions(stage.substitutions().stream()
                .map(substitution -> new Substitution()
                    .position(substitution.position())
                    .withdrawn(ApiMapper.toApi(riders.get(substitution.withdrawnRiderId())))
                    .replacement(ApiMapper.toApi(riders.get(substitution.replacementRiderId())))
                    .scoresFromStage(substitution.scoresFromStage()))
                .toList())
            .riderPoints(stage.scores().stream()
                .map(line -> new RiderPoints()
                    .position(line.position())
                    .rider(ApiMapper.toApi(riders.get(line.riderId())))
                    .rule(ScoringRule.valueOf(line.rule().name()))
                    .points(line.points()))
                .toList());
    }

    static PredictionPoints toApi(PredictionScore score, Map<UUID, Rider> riders) {
        return new PredictionPoints()
            .classification(com.rvdijkz.tour.api.model.Classification.valueOf(
                score.prediction().classification().name()))
            .predictedPlace(score.prediction().place())
            .rider(ApiMapper.toApi(riders.get(score.prediction().riderId())))
            .basePoints(score.basePoints())
            .exactPlaceBonus(score.exactPlaceBonus());
    }

    private static List<Integer> bibs(List<UUID> riderIds, Map<UUID, Rider> riders) {
        return riderIds.stream().map(id -> bib(id, riders)).toList();
    }

    private static Integer bib(UUID riderId, Map<UUID, Rider> riders) {
        return riders.get(riderId).raceBibNumber();
    }
}
