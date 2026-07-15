export type Treatment = {
  id: string;
  name: string;
  description: string;
  duration: string;
  icon: string;
  color: string;
  price: number | null;
};

export type TimeSlot = { time: string; available: boolean };

export type AppStatus = "pendiente" | "confirmada" | "completada" | "cancelada";

export type Appointment = {
  id: string;
  patientName: string;
  phone: string;
  email: string;
  treatment: string;
  date: Date;
  time: string;
  notes: string;
  status: AppStatus;
  isUrgent: boolean;
  createdAt: Date;
};
