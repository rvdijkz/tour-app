package com.rvdijkz.tour.service;

import com.rvdijkz.tour.domain.EntryVersion;
import com.rvdijkz.tour.domain.Violation;
import java.util.List;
import java.util.UUID;

/** @param draft and submitted are null when nothing has been saved yet */
public record MyEntryView(
    UUID editionId,
    boolean editable,
    EntryVersion draft,
    EntryVersion submitted,
    List<Violation> draftViolations
) {

    public boolean unsubmittedChanges() {
        return draft != null && (submitted == null || !draft.data().equals(submitted.data()));
    }
}
