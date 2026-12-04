// HU-2 · tabla fotos_espacio (hija de espacios)
// espacioId se crea en relaciones.js
import sequelize from '../config/database.js'
import { DataTypes } from 'sequelize'

const FotoEspacio = sequelize.define('fotoEspacio', {
  id: {
    type: DataTypes.INTEGER,
    primaryKey: true,
    autoIncrement: true
  },
  nombre: {                 // nombre del archivo, para mostrarlo en el formulario
    type: DataTypes.STRING,
    allowNull: true
  },
  url: {                    // data URL (base64) o enlace. TEXT porque puede ser largo
    type: DataTypes.TEXT,
    allowNull: false
  },
  orden: {                  // 0 = foto principal
    type: DataTypes.INTEGER,
    allowNull: false,
    defaultValue: 0
  }
}, {
  tableName: 'fotos_espacio'
})

export default FotoEspacio
