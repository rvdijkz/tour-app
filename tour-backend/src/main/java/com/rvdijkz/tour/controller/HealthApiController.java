package com.rvdijkz.tour.controller;

import com.rvdijkz.tour.api.controller.HealthApi;
import com.rvdijkz.tour.api.model.HealthStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.RestController;

@RestController
public class HealthApiController implements HealthApi {

    @Override
    public ResponseEntity<HealthStatus> getHealth() {
        HealthStatus healthStatus = new HealthStatus();
        healthStatus.setStatus("UP");
        return ResponseEntity.ok(healthStatus);
    }
}
