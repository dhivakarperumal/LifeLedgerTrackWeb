const express = require("express");
const { requireAuth } = require("../middleware/auth");
const controller = require("../controllers/codeSettingsController");

const router = express.Router();
router.use(requireAuth);

router.get("/:scope", controller.getSettings);
router.put("/:scope", controller.updateSettings);

module.exports = router;
