const express = require("express");
const { requireAuth } = require("../middleware/auth");
const importController = require("../controllers/importController");

const router = express.Router();

router.use(requireAuth);
router.post("/customers", importController.requireAdmin, importController.importCustomers);

module.exports = router;
