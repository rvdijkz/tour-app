package com.rvdijkz.tour.application;

import com.rvdijkz.tour.api.model.ImportStatus;
import com.rvdijkz.tour.api.model.RiderImportResponse;
import com.rvdijkz.tour.persistence.entity.PlayerPredictionVersionEntity;
import com.rvdijkz.tour.persistence.entity.RiderEntity;
import com.rvdijkz.tour.persistence.repository.PlayerPredictionVersionRepository;
import com.rvdijkz.tour.persistence.repository.RiderRepository;
import jakarta.persistence.EntityManager;
import java.io.IOException;
import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;
import java.util.stream.Stream;
import org.apache.poi.ss.usermodel.Cell;
import org.apache.poi.ss.usermodel.CellType;
import org.apache.poi.ss.usermodel.DataFormatter;
import org.apache.poi.ss.usermodel.Row;
import org.apache.poi.ss.usermodel.Sheet;
import org.apache.poi.xssf.usermodel.XSSFWorkbook;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;

@Service
public class RiderImportService {
    private static final long MAX_FILE_BYTES = 5L * 1024 * 1024;
    private static final int MAX_ROWS = 10000;
    private static final int MAX_ERRORS = 100;
    private static final int MIN_RIDER_VALUE = 2;
    private static final int MAX_RIDER_VALUE = 86;
    private static final int MAX_NAME_LENGTH = 120;
    private static final List<String> HEADERS = List.of("gameRiderNumber", "name", "value", "nationality");

    private final RiderRepository riders;
    private final PlayerPredictionVersionRepository predictions;
    private final EntityManager entityManager;

    public RiderImportService(RiderRepository riders, PlayerPredictionVersionRepository predictions, EntityManager entityManager) {
        this.riders = riders;
        this.predictions = predictions;
        this.entityManager = entityManager;
    }

    @Transactional(propagation = Propagation.MANDATORY)
    public RiderImportResponse importWorkbook(long editionId, MultipartFile file) {
        List<String> errors = new ArrayList<>();
        List<RiderRow> rows = readWorkbook(file, errors);
        if (!errors.isEmpty()) return rejected(errors);

        List<RiderEntity> existing = riders.findByEditionIdOrderByGameRiderNumberAsc(editionId);
        Map<Integer, RiderEntity> byNumber = existing.stream().collect(Collectors.toMap(RiderEntity::getGameRiderNumber, rider -> rider));
        Set<Integer> importedNumbers = rows.stream().map(RiderRow::number).collect(Collectors.toSet());
        List<RiderEntity> removed = existing.stream().filter(rider -> !importedNumbers.contains(rider.getGameRiderNumber())).toList();
        Set<Long> removedIds = removed.stream().map(RiderEntity::getId).collect(Collectors.toSet());
        boolean referenced = predictions.findByIdEditionId(editionId).stream()
            .flatMap(this::predictionRiderIds).anyMatch(removedIds::contains);
        if (referenced) errors.add("The import removes riders referenced by saved predictions.");

        Set<Integer> raceBibs = new HashSet<>();
        for (RiderRow row : rows) {
            RiderEntity previous = byNumber.get(row.number());
            int raceBib = previous == null ? row.number() : previous.getRaceBibNumber();
            if (!raceBibs.add(raceBib)) errors.add("The imported riders would have duplicate race bib numbers.");
        }
        if (!errors.isEmpty()) return rejected(errors);

        long nextId = entityManager.createQuery("select coalesce(max(r.id), 0) + 1 from RiderEntity r", Long.class).getSingleResult();
        riders.deleteAll(removed);
        riders.flush();
        for (RiderRow row : rows) {
            RiderEntity rider = byNumber.get(row.number());
            boolean newRider = rider == null;
            if (rider == null) {
                rider = new RiderEntity();
                rider.setId(nextId++);
                rider.setEditionId(editionId);
                rider.setGameRiderNumber(row.number());
                rider.setRaceBibNumber(row.number());
                rider.setWithdrawn(false);
            }
            rider.setName(row.name());
            rider.setValue(row.value());
            rider.setNationality(row.nationality());
            if (newRider) entityManager.persist(rider);
        }
        entityManager.flush();
        return new RiderImportResponse(ImportStatus.ACCEPTED, rows.size());
    }

    private List<RiderRow> readWorkbook(MultipartFile file, List<String> errors) {
        if (file.getSize() > MAX_FILE_BYTES) {
            errors.add("The workbook exceeds the maximum size of 5 MiB.");
            return List.of();
        }
        try (XSSFWorkbook workbook = new XSSFWorkbook(file.getInputStream())) {
            if (workbook.getNumberOfSheets() == 0) {
                errors.add("The workbook must contain a first sheet.");
                return List.of();
            }
            Sheet sheet = workbook.getSheetAt(0);
            DataFormatter formatter = new DataFormatter(Locale.ROOT);
            Row header = sheet.getRow(0);
            for (int index = 0; index < HEADERS.size(); index++) {
                if (!HEADERS.get(index).equals(text(header, index, formatter))) {
                    errors.add("The first row must contain: " + String.join(", ", HEADERS) + ".");
                    return List.of();
                }
            }
            if (sheet.getLastRowNum() > MAX_ROWS) {
                errors.add("The workbook contains too many rows.");
                return List.of();
            }
            List<RiderRow> rows = new ArrayList<>();
            Set<Integer> numbers = new HashSet<>();
            for (int rowIndex = 1; rowIndex <= sheet.getLastRowNum() && errors.size() < MAX_ERRORS; rowIndex++) {
                Row row = sheet.getRow(rowIndex);
                List<String> values = new ArrayList<>();
                for (int column = 0; column < HEADERS.size(); column++) values.add(text(row, column, formatter));
                if (values.stream().allMatch(String::isBlank)) continue;
                Integer number = wholeNumber(values.get(0));
                Integer value = wholeNumber(values.get(2));
                String name = values.get(1);
                String nationality = values.get(3).toUpperCase(Locale.ROOT);
                String prefix = "Row " + (rowIndex + 1) + ": ";
                if (number == null || number < 1) errors.add(prefix + "game rider number must be a positive whole number.");
                else if (!numbers.add(number)) errors.add(prefix + "game rider number is duplicated.");
                if (name.isBlank() || name.length() > MAX_NAME_LENGTH) errors.add(prefix + "name must contain 1 to 120 characters.");
                if (value == null || value < MIN_RIDER_VALUE || value > MAX_RIDER_VALUE) errors.add(prefix + "value must be a whole number from 2 to 86.");
                if (!nationality.matches("[A-Z0-9]{3}")) errors.add(prefix + "nationality must contain three alphanumeric characters.");
                if (number != null && value != null) rows.add(new RiderRow(number, name, value, nationality));
            }
            if (rows.isEmpty() && errors.isEmpty()) errors.add("The workbook must contain at least one rider.");
            return rows;
        } catch (IOException | RuntimeException exception) {
            errors.add("The file must be a valid .xlsx workbook without formulas.");
            return List.of();
        }
    }

    private String text(Row row, int column, DataFormatter formatter) {
        if (row == null) return "";
        Cell cell = row.getCell(column);
        if (cell == null) return "";
        if (cell.getCellType() == CellType.FORMULA || cell.getCellType() == CellType.ERROR) {
            throw new IllegalArgumentException("Formulas and error cells are not supported.");
        }
        if (cell.getCellType() == CellType.NUMERIC) {
            return BigDecimal.valueOf(cell.getNumericCellValue()).stripTrailingZeros().toPlainString();
        }
        return formatter.formatCellValue(cell).trim();
    }

    private Integer wholeNumber(String value) {
        try {
            return new BigDecimal(value).intValueExact();
        } catch (NumberFormatException | ArithmeticException exception) {
            return null;
        }
    }

    private Stream<Long> predictionRiderIds(PlayerPredictionVersionEntity prediction) {
        return Stream.of(prediction.getGeneralRiderIds(), prediction.getPointsRiderIds(), prediction.getMountainsRiderIds())
            .flatMap(List::stream);
    }

    private RiderImportResponse rejected(List<String> errors) {
        return new RiderImportResponse(ImportStatus.REJECTED, 0).errors(errors);
    }

    private record RiderRow(int number, String name, int value, String nationality) {}
}


