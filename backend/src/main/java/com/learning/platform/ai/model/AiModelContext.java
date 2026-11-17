package com.learning.platform.ai.model;

import com.learning.platform.exception.BusinessException;
import java.util.concurrent.Callable;

/** Request-local selection. Worker jobs explicitly capture it instead of inheriting mutable state. */
public final class AiModelContext {
    private static final ThreadLocal<String> SELECTED = new ThreadLocal<>();
    private AiModelContext() {}
    public static String current() { return SELECTED.get() == null ? "default" : SELECTED.get(); }
    public static String validate(String id) {
        String value = id == null || id.isBlank() ? "default" : id.trim();
        if (!value.matches("[A-Za-z0-9_-]{1,200}")) throw new BusinessException(400, "模型选择无效，请重新选择。");
        return value;
    }
    public static <T> T withModel(String id, Callable<T> work) throws Exception {
        String previous = SELECTED.get();
        SELECTED.set(validate(id));
        try { return work.call(); }
        finally { if (previous == null) SELECTED.remove(); else SELECTED.set(previous); }
    }
    public static Runnable wrap(Runnable work) {
        String id = current();
        return () -> {
            try { withModel(id, () -> { work.run(); return null; }); }
            catch (RuntimeException error) { throw error; }
            catch (Exception error) { throw new IllegalStateException(error); }
        };
    }
}
