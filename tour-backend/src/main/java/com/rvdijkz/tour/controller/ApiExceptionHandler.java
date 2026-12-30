package com.rvdijkz.tour.controller;

import com.rvdijkz.tour.api.model.FieldError;
import com.rvdijkz.tour.api.model.Problem;
import com.rvdijkz.tour.api.model.ProblemCode;
import com.rvdijkz.tour.domain.ErrorCode;
import com.rvdijkz.tour.domain.RuleViolationException;
import jakarta.validation.ConstraintViolationException;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.method.annotation.HandlerMethodValidationException;
import org.springframework.web.method.annotation.MethodArgumentTypeMismatchException;
import org.springframework.web.multipart.MultipartException;
import org.springframework.web.multipart.support.MissingServletRequestPartException;

@RestControllerAdvice
public class ApiExceptionHandler {

    @ExceptionHandler(RuleViolationException.class)
    public ResponseEntity<Problem> handleRuleViolation(RuleViolationException exception) {
        Problem problem = problem(ProblemCode.valueOf(exception.code().name()), exception.getMessage());
        exception.violations().forEach(violation -> problem.addErrorsItem(
            new FieldError().field(violation.field()).row(violation.row()).message(violation.message())));
        return ResponseEntity.status(status(exception.code())).body(problem);
    }

    @ExceptionHandler(MethodArgumentNotValidException.class)
    public ResponseEntity<Problem> handleInvalidBody(MethodArgumentNotValidException exception) {
        Problem problem = problem(ProblemCode.VALIDATION_FAILED, "The request is invalid");
        List<org.springframework.validation.FieldError> fieldErrors = exception.getBindingResult().getFieldErrors();
        fieldErrors.forEach(error -> problem.addErrorsItem(
            new FieldError().field(error.getField()).message(error.getDefaultMessage())));
        return ResponseEntity.badRequest().body(problem);
    }

    @ExceptionHandler({
        HttpMessageNotReadableException.class,
        ConstraintViolationException.class,
        HandlerMethodValidationException.class,
        MethodArgumentTypeMismatchException.class,
        MultipartException.class,
        MissingServletRequestPartException.class
    })
    public ResponseEntity<Problem> handleUnreadableRequest(Exception exception) {
        return ResponseEntity.badRequest()
            .body(problem(ProblemCode.VALIDATION_FAILED, "The request is malformed or contains an invalid value"));
    }

    private Problem problem(ProblemCode code, String message) {
        return new Problem().code(code).message(message);
    }

    private HttpStatus status(ErrorCode code) {
        return switch (code) {
            case VALIDATION_FAILED, RIDER_IMPORT_INVALID, ENTRY_INVALID -> HttpStatus.BAD_REQUEST;
            case NOT_FOUND -> HttpStatus.NOT_FOUND;
            case FORBIDDEN -> HttpStatus.FORBIDDEN;
            case ENTRY_CLOSED, ENTRY_DEADLINE_NOT_SET, EDITION_READ_ONLY, EDITION_YEAR_NOT_LATER, PREVIOUS_EDITION_NOT_FINISHED,
                 SETTING_LOCKED, REOPENING_NOT_ALLOWED, RIDER_IMPORT_BLOCKED,
                 STAGE_LOCKED, FINAL_STAGE_NOT_PUBLISHED -> HttpStatus.CONFLICT;
        };
    }
}
