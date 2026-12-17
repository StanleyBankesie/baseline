import Joi from "joi";

export const forgotRequestSchema = Joi.object({
  identifier: Joi.string().min(3).max(100).required(),
  email: Joi.string().email().required(),
});

export const resetPasswordSchema = Joi.object({
  identifier: Joi.string().min(3).max(100).required(),
  otp: Joi.string().length(6).required(),
  new_password: Joi.string().min(8).max(100).required(),
});

export default {
  forgotRequestSchema,
  resetPasswordSchema,
};
