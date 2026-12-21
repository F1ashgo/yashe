package com.yashe.controller;

import com.yashe.dto.ApiResponse;
import com.yashe.service.PromoException;
import com.yashe.service.TourException;
import jakarta.validation.ConstraintViolationException;
import java.util.stream.Collectors;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.method.annotation.MethodArgumentTypeMismatchException;
import org.springframework.web.multipart.MaxUploadSizeExceededException;
import org.springframework.web.multipart.MultipartException;
import org.springframework.web.multipart.support.MissingServletRequestPartException;
import org.springframework.web.servlet.resource.NoResourceFoundException;
import org.springframework.web.bind.MissingServletRequestParameterException;

@RestControllerAdvice
public class GlobalExceptionHandler {
    private static final Logger LOG = LoggerFactory.getLogger(GlobalExceptionHandler.class);

    @ExceptionHandler(MethodArgumentNotValidException.class)
    public ResponseEntity<ApiResponse> validation(MethodArgumentNotValidException exception) {
        String message = exception.getBindingResult().getFieldErrors().stream()
            .map(error -> error.getDefaultMessage())
            .distinct()
            .collect(Collectors.joining("；"));
        return ResponseEntity.badRequest().body(ApiResponse.error(400, message));
    }

    @ExceptionHandler({ConstraintViolationException.class, HttpMessageNotReadableException.class})
    public ResponseEntity<ApiResponse> badRequest(Exception exception) {
        return ResponseEntity.badRequest().body(ApiResponse.error(400, "请求参数无效"));
    }

    @ExceptionHandler(PromoException.class)
    public ResponseEntity<ApiResponse> promo(PromoException exception) {
        return ResponseEntity.status(exception.getStatus())
            .body(ApiResponse.error(exception.getStatus(), exception.getMessage()));
    }

    @ExceptionHandler(TourException.class)
    public ResponseEntity<ApiResponse> tour(TourException exception) {
        return ResponseEntity.status(exception.getStatus())
            .body(ApiResponse.error(exception.getStatus(), exception.getMessage()));
    }

    @ExceptionHandler(MaxUploadSizeExceededException.class)
    public ResponseEntity<ApiResponse> uploadTooLarge(MaxUploadSizeExceededException exception) {
        return ResponseEntity.status(413).body(ApiResponse.error(413, "文件过大"));
    }

    @ExceptionHandler({
        MultipartException.class,
        MissingServletRequestPartException.class,
        MissingServletRequestParameterException.class,
        MethodArgumentTypeMismatchException.class
    })
    public ResponseEntity<ApiResponse> badRequestParams(Exception exception) {
        return ResponseEntity.badRequest().body(ApiResponse.error(400, "请求参数无效"));
    }

    @ExceptionHandler(NoResourceFoundException.class)
    public ResponseEntity<ApiResponse> notFound(NoResourceFoundException exception) {
        return ResponseEntity.status(404).body(ApiResponse.error(404, "资源不存在"));
    }

    @ExceptionHandler(Exception.class)
    public ResponseEntity<ApiResponse> unexpected(Exception exception) {
        LOG.error("Unhandled API error", exception);
        return ResponseEntity.internalServerError().body(ApiResponse.error(500, "服务器暂时无法处理请求"));
    }
}
