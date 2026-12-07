import { Router } from "express";
import auth from "../../middlewares/auth";
import { OperationsController } from "./operations.controller";

const router = Router();

// Admin Date Schedule & Date Capacity Overrides
router.get("/schedule", auth("SUPER_ADMIN", "ADMIN"), OperationsController.getScheduleOverview);
router.post("/date-blocks", auth("SUPER_ADMIN", "ADMIN"), OperationsController.upsertDateBlock);
router.delete("/date-blocks/:id", auth("SUPER_ADMIN", "ADMIN"), OperationsController.deleteDateBlock);

// Crew / Staff Directory
router.get("/staff", auth("SUPER_ADMIN", "ADMIN"), OperationsController.getAllStaff);
router.post("/staff", auth("SUPER_ADMIN", "ADMIN"), OperationsController.createStaff);
router.patch("/staff/:id", auth("SUPER_ADMIN", "ADMIN"), OperationsController.updateStaff);
router.delete("/staff/:id", auth("SUPER_ADMIN", "ADMIN"), OperationsController.deleteStaff);

// Event Worker Assignments, Tagging, Positions, Benefits & Payroll
router.put("/events/:eventId/crew", auth("SUPER_ADMIN", "ADMIN"), OperationsController.syncEventCrewTags);
router.post("/assignments", auth("SUPER_ADMIN", "ADMIN"), OperationsController.assignStaffToEvent);
router.patch("/assignments/:id", auth("SUPER_ADMIN", "ADMIN"), OperationsController.updateStaffAssignment);
router.delete("/assignments/:id", auth("SUPER_ADMIN", "ADMIN"), OperationsController.deleteStaffAssignment);

// Event Operational Expenses
router.post("/expenses", auth("SUPER_ADMIN", "ADMIN"), OperationsController.createEventExpense);
router.patch("/expenses/:id", auth("SUPER_ADMIN", "ADMIN"), OperationsController.updateEventExpense);
router.delete("/expenses/:id", auth("SUPER_ADMIN", "ADMIN"), OperationsController.deleteEventExpense);

// Event Profit & Loss Accounting Summary
router.get("/accounting", auth("SUPER_ADMIN", "ADMIN"), OperationsController.getAccountingReport);

export const OperationsRoutes = router;
