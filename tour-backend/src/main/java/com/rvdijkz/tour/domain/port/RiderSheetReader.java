package com.rvdijkz.tour.domain.port;

import com.rvdijkz.tour.domain.RiderRow;
import java.io.InputStream;
import java.util.List;

public interface RiderSheetReader {

    List<RiderRow> read(InputStream spreadsheet);
}
