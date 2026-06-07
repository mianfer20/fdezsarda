import { Router, type IRouter } from "express";
import healthRouter from "./health";
import modulesRouter from "./modules";
import foldersRouter from "./folders";
import documentsRouter from "./documents";
import debtorsRouter from "./debtors";
import moneyToPayRouter from "./moneytopay";
import bankTransactionsRouter from "./bankTransactions";
import dashboardRouter from "./dashboard";
import accountsRouter from "./accounts";
import exportRouter from "./export";

const router: IRouter = Router();

router.use(healthRouter);
router.use(modulesRouter);
router.use(foldersRouter);
router.use(documentsRouter);
router.use(debtorsRouter);
router.use(moneyToPayRouter);
router.use(bankTransactionsRouter);
router.use(dashboardRouter);
router.use(accountsRouter);
router.use(exportRouter);

export default router;
