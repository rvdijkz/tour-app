package com.rvdijkz.tour.excel;

import com.rvdijkz.tour.domain.ErrorCode;
import com.rvdijkz.tour.domain.RiderRow;
import com.rvdijkz.tour.domain.RuleViolationException;
import com.rvdijkz.tour.domain.Violation;
import com.rvdijkz.tour.domain.port.RiderSheetReader;
import java.io.IOException;
import java.io.InputStream;
import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.EnumMap;
import java.util.List;
import java.util.Map;
import org.apache.poi.ss.usermodel.Cell;
import org.apache.poi.ss.usermodel.CellType;
import org.apache.poi.ss.usermodel.DataFormatter;
import org.apache.poi.ss.usermodel.Row;
import org.apache.poi.ss.usermodel.Sheet;
import org.apache.poi.ss.usermodel.Workbook;
import org.apache.poi.xssf.usermodel.XSSFWorkbook;
import org.springframework.stereotype.Component;

/** Reads the first sheet of an .xlsx file whose first row holds the column names, in any order. */
@Component
public class PoiRiderSheetReader implements RiderSheetReader {

    private enum Column {
        NAME("Name"), NUMBER("Number"), VALUE("Value"), NATIONALITY("Nationality");

        private final String header;

        Column(String header) {
            this.header = header;
        }
    }

    @Override
    public List<RiderRow> read(InputStream spreadsheet) {
        try (Workbook workbook = new XSSFWorkbook(spreadsheet)) {
            return readSheet(workbook.getSheetAt(0));
        } catch (RuleViolationException exception) {
            throw exception;
        } catch (IOException | RuntimeException exception) {
            // POI reports corrupt files with a variety of unchecked exceptions
            throw invalid("The file is not a readable .xlsx workbook");
        }
    }

    private List<RiderRow> readSheet(Sheet sheet) {
        DataFormatter formatter = new DataFormatter();
        Map<Column, Integer> columns = findColumns(sheet.getRow(0), formatter);
        List<RiderRow> rows = new ArrayList<>();
        for (Row row : sheet) {
            if (row.getRowNum() == 0 || isBlank(row, formatter)) {
                continue;
            }
            rows.add(new RiderRow(
                row.getRowNum() + 1,
                text(row, columns.get(Column.NAME), formatter),
                number(row, columns.get(Column.NUMBER)),
                number(row, columns.get(Column.VALUE)),
                text(row, columns.get(Column.NATIONALITY), formatter)));
        }
        return rows;
    }

    private Map<Column, Integer> findColumns(Row header, DataFormatter formatter) {
        Map<Column, Integer> columns = new EnumMap<>(Column.class);
        if (header != null) {
            for (Cell cell : header) {
                String title = formatter.formatCellValue(cell).trim();
                for (Column column : Column.values()) {
                    if (column.header.equalsIgnoreCase(title)) {
                        columns.put(column, cell.getColumnIndex());
                    }
                }
            }
        }
        if (columns.size() != Column.values().length) {
            throw invalid("The first row must contain the columns Name, Number, Value and Nationality");
        }
        return columns;
    }

    private boolean isBlank(Row row, DataFormatter formatter) {
        for (Cell cell : row) {
            if (!formatter.formatCellValue(cell).isBlank()) {
                return false;
            }
        }
        return true;
    }

    private String text(Row row, int column, DataFormatter formatter) {
        return formatter.formatCellValue(row.getCell(column)).trim();
    }

    private BigDecimal number(Row row, int column) {
        Cell cell = row.getCell(column);
        if (cell == null || cell.getCellType() != CellType.NUMERIC) {
            return null;
        }
        return BigDecimal.valueOf(cell.getNumericCellValue());
    }

    private RuleViolationException invalid(String message) {
        return new RuleViolationException(ErrorCode.RIDER_IMPORT_INVALID, message,
            List.of(new Violation("file", null, message)));
    }
}
