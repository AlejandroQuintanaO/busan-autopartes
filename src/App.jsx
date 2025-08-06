// Importaciones de React y Firebase
import React, { useState, useEffect, useMemo } from 'react';
import { initializeApp } from 'firebase/app';
import { getAuth, signInAnonymously, onAuthStateChanged } from 'firebase/auth';
import { getFirestore, collection, onSnapshot, doc, setDoc, query, deleteDoc } from 'firebase/firestore';

// --- CONFIGURACIÓN DE FIREBASE ---
// Lee las variables de entorno para Netlify, con un fallback para el desarrollo local.
const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY || (typeof __firebase_config !== 'undefined' ? JSON.parse(__firebase_config).apiKey : undefined),
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || (typeof __firebase_config !== 'undefined' ? JSON.parse(__firebase_config).authDomain : undefined),
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || (typeof __firebase_config !== 'undefined' ? JSON.parse(__firebase_config).projectId : undefined),
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || (typeof __firebase_config !== 'undefined' ? JSON.parse(__firebase_config).storageBucket : undefined),
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || (typeof __firebase_config !== 'undefined' ? JSON.parse(__firebase_config).messagingSenderId : undefined),
  appId: import.meta.env.VITE_FIREBASE_APP_ID || (typeof __firebase_config !== 'undefined' ? JSON.parse(__firebase_config).appId : undefined)
};

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);

// --- COMPONENTES DE LA APLICACIÓN ---

// ** 1. Componente Principal: App **
const App = () => {
    const [currentPage, setCurrentPage] = useState('Inventario');
    const [data, setData] = useState({ repuestos: [], vehiculos: [], proveedores: [], categorias: [], marcas: [] });
    
    const [modals, setModals] = useState({ repuesto: false, vehiculo: false, proveedor: false, categoria: false, confirm: false });
    const [editingItem, setEditingItem] = useState(null);
    const [itemToDelete, setItemToDelete] = useState(null);

    const [isAuthReady, setIsAuthReady] = useState(false);
    const [userId, setUserId] = useState(null);

    useEffect(() => {
        const unsubscribe = onAuthStateChanged(auth, async (user) => {
            if (user) {
                setUserId(user.uid);
                setIsAuthReady(true);
            } else {
                try {
                    await signInAnonymously(auth);
                } catch (error) { console.error("Error en la autenticación anónima:", error); }
            }
        });
        return () => unsubscribe();
    }, []);

    useEffect(() => {
        if (!isAuthReady || !userId) return;
        
        const appIdForPath = typeof __app_id !== 'undefined' ? __app_id : 'busan-autopartes-prod';

        const collectionsToLoad = ['repuestos', 'vehiculos', 'proveedores', 'categorias', 'marcas'];
        
        const unsubscribers = collectionsToLoad.map(collectionName => {
            const collectionPath = `artifacts/${appIdForPath}/users/${userId}/${collectionName}`;
            const q = query(collection(db, collectionPath));
            return onSnapshot(q, (snapshot) => {
                const collectionData = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
                setData(prevData => ({ ...prevData, [collectionName]: collectionData }));
            }, (error) => console.error(`Error al obtener ${collectionName}: `, error));
        });

        return () => unsubscribers.forEach(unsub => unsub());
    }, [isAuthReady, userId]);

    const openModal = (modalName, itemToEdit = null) => {
        setEditingItem(itemToEdit);
        setModals(prev => ({ ...prev, [modalName]: true }));
    };

    const closeModal = (modalName) => {
        setModals(prev => ({ ...prev, [modalName]: false }));
        setEditingItem(null);
    };

    const handleSave = async (collectionName, documentData, id) => {
        if (!isAuthReady || !userId) return;
        const appIdForPath = typeof __app_id !== 'undefined' ? __app_id : 'busan-autopartes-prod';
        const collectionPath = `artifacts/${appIdForPath}/users/${userId}/${collectionName}`;
        const docRef = doc(db, collectionPath, id);
        const dataToSave = editingItem ? documentData : { ...documentData, fechaCreacion: new Date() };
        await setDoc(docRef, dataToSave, { merge: true });
    };

    const handleDelete = (item, type) => {
        setItemToDelete({ item, type });
        setModals(prev => ({ ...prev, confirm: true }));
    };

    const confirmDelete = async () => {
        if (!itemToDelete || !isAuthReady || !userId) return;
        const { item, type } = itemToDelete;
        const appIdForPath = typeof __app_id !== 'undefined' ? __app_id : 'busan-autopartes-prod';
        const collectionPath = `artifacts/${appIdForPath}/users/${userId}/${type}`;
        await deleteDoc(doc(db, collectionPath, item.id));
        setItemToDelete(null);
        closeModal('confirm');
    };

    return (
        <div className="flex h-screen bg-gray-100 font-sans">
            <Sidebar currentPage={currentPage} setCurrentPage={setCurrentPage} />
            <main className="flex-1 flex flex-col p-4 md:p-8 overflow-y-auto">
                {currentPage === 'Inventario' && <InventarioPage repuestos={data.repuestos} vehiculos={data.vehiculos} categorias={data.categorias} onAdd={() => openModal('repuesto')} onEdit={(item) => openModal('repuesto', item)} onDelete={(item) => handleDelete(item, 'repuestos')} />}
                {currentPage === 'Vehículos' && <VehiculosPage vehiculos={data.vehiculos} marcas={data.marcas} onSaveMarca={(...args) => handleSave('marcas', ...args)} onDeleteMarca={(item) => handleDelete(item, 'marcas')} onAddModel={() => openModal('vehiculo')} onEditModel={(item) => openModal('vehiculo', item)} onDeleteModel={(item) => handleDelete(item, 'vehiculos')} />}
                {currentPage === 'Proveedores' && <ProveedoresPage proveedores={data.proveedores} onAdd={() => openModal('proveedor')} onEdit={(item) => openModal('proveedor', item)} onDelete={(item) => handleDelete(item, 'proveedores')} />}
                {currentPage === 'Categorías' && <CategoriasPage categorias={data.categorias} onSave={(cats) => handleSave('categorias', { list: cats }, 'main-list')} />}
                {currentPage === 'Generador SKU' && <CodigoGeneratorPage repuestos={data.repuestos} categorias={data.categorias} />}
                {currentPage === 'Ventas' && <PlaceholderPage title="Gestión de Ventas" />}
            </main>
            
            <AddRepuestoModal isOpen={modals.repuesto} onClose={() => closeModal('repuesto')} onSave={(data) => handleSave('repuestos', data, data.sku).then(() => closeModal('repuesto'))} editingItem={editingItem} vehiculosDisponibles={data.vehiculos} proveedoresDisponibles={data.proveedores} categoriasDisponibles={data.categorias} repuestosExistentes={data.repuestos} />
            <AddVehiculoModal isOpen={modals.vehiculo} onClose={() => closeModal('vehiculo')} onSave={(data, id) => handleSave('vehiculos', data, id || `${data.marca}-${data.modelo}-${data.anioInicio}-${data.anioFin || 'presente'}`.toLowerCase().replace(/\s/g, '-')).then(() => closeModal('vehiculo'))} editingItem={editingItem} marcasDisponibles={data.marcas} />
            <AddProveedorModal isOpen={modals.proveedor} onClose={() => closeModal('proveedor')} onSave={(data, id) => handleSave('proveedores', data, id || data.rut).then(() => closeModal('proveedor'))} editingItem={editingItem} />
            <ConfirmDeleteModal isOpen={modals.confirm} onClose={() => closeModal('confirm')} onConfirm={confirmDelete} itemType={itemToDelete?.type} />
        </div>
    );
};

// ... (El resto de los componentes de la aplicación se mantienen igual que en la v5.7)
const Sidebar = ({ currentPage, setCurrentPage }) => {
    const navItems = ['Inventario', 'Vehículos', 'Proveedores', 'Categorías', 'Generador SKU', 'Ventas'];
    const icons = { Inventario: '📦', Vehículos: '🚗', Proveedores: '🚚', Categorías: '🏷️', 'Generador SKU': '🔢', Ventas: '🛒' };
    return (
        <nav className="w-20 md:w-64 bg-white shadow-lg flex flex-col">
            <div className="flex items-center justify-center md:justify-start md:pl-6 h-20 border-b">
                <span className="text-blue-600 text-2xl font-bold">AUTO</span><span className="text-gray-700 text-2xl font-bold">PARTS</span>
            </div>
            <ul className="flex-1 mt-6">
                {navItems.map(item => (
                    <li key={item} className="mb-2">
                        <a href="#" onClick={(e) => { e.preventDefault(); setCurrentPage(item); }}
                            className={`flex items-center py-3 px-6 text-gray-700 transition-colors duration-200 ${currentPage === item ? 'bg-blue-50 border-r-4 border-blue-500 text-blue-600 font-semibold' : 'hover:bg-gray-100'}`}>
                            <span className="text-2xl">{icons[item]}</span>
                            <span className="mx-4 hidden md:inline">{item}</span>
                        </a>
                    </li>
                ))}
            </ul>
        </nav>
    );
};
const InventarioPage = ({ repuestos, vehiculos, categorias, onAdd, onEdit, onDelete }) => {
    const [viewMode, setViewMode] = useState('list');
    const [editMode, setEditMode] = useState(false);
    const [searchMode, setSearchMode] = useState('compatibilidad'); // 'compatibilidad' o 'medidas'
    const [filters, setFilters] = useState({ search: '', marca: '', modelo: '', anio: '', categoria: '' });
    const [dimensionFilters, setDimensionFilters] = useState([{ nombre: '', valor: '' }]);
    const [sortConfig, setSortConfig] = useState({ key: 'sku', direction: 'ascending' });
    const [detailModalOpen, setDetailModalOpen] = useState(false);
    const [selectedRepuesto, setSelectedRepuesto] = useState(null);

    const handleFilterChange = (e) => {
        const { name, value } = e.target;
        setFilters(prev => ({ ...prev, [name]: value, ...(name === 'marca' && { modelo: '' }) }));
    };

    const sortedAndFilteredRepuestos = useMemo(() => {
        let result = [...repuestos];

        if (searchMode === 'compatibilidad') {
            result = result.filter(r => {
                const search = filters.search.toLowerCase();
                if (filters.search && !(
                    r.nombre.toLowerCase().includes(search) ||
                    r.sku.toLowerCase().includes(search) ||
                    r.marca.toLowerCase().includes(search) ||
                    (r.codigoOEM && r.codigoOEM.toLowerCase().includes(search))
                )) return false;

                if (filters.categoria && r.categoriaId !== filters.categoria) return false;
                
                if (filters.marca) {
                    const vehiculosFiltradosIds = new Set(vehiculos.filter(v =>
                        v.marca === filters.marca &&
                        (!filters.modelo || v.modelo === filters.modelo) &&
                        (!filters.anio || (parseInt(filters.anio) >= parseInt(v.anioInicio) && (!v.anioFin || parseInt(filters.anio) <= parseInt(v.anioFin))))
                    ).map(v => v.id));
                    if (vehiculosFiltradosIds.size === 0) return false;
                    if (!r.vehiculosCompatibles || !r.vehiculosCompatibles.some(vid => vehiculosFiltradosIds.has(vid))) return false;
                }
                return true;
            });
        } else { // Búsqueda por medidas
            const activeDimFilters = dimensionFilters.filter(f => f.nombre && f.valor);
            if (activeDimFilters.length > 0) {
                result = result.filter(r => {
                    if (!r.dimensiones || r.dimensiones.length === 0) return false;
                    return activeDimFilters.every(filter => {
                        return r.dimensiones.some(dim => 
                            dim.nombre.toLowerCase() === filter.nombre.toLowerCase() &&
                            dim.valor.toLowerCase() === filter.valor.toLowerCase()
                        );
                    });
                });
            }
        }

        if (sortConfig.key) {
            result.sort((a, b) => {
                const aValue = a[sortConfig.key] || '';
                const bValue = b[sortConfig.key] || '';
                if (aValue < bValue) {
                    return sortConfig.direction === 'ascending' ? -1 : 1;
                }
                if (aValue > bValue) {
                    return sortConfig.direction === 'ascending' ? 1 : -1;
                }
                return 0;
            });
        }

        return result;
    }, [repuestos, vehiculos, filters, searchMode, dimensionFilters, sortConfig]);

    const requestSort = (key) => {
        let direction = 'ascending';
        if (sortConfig.key === key && sortConfig.direction === 'ascending') {
            direction = 'descending';
        }
        setSortConfig({ key, direction });
    };

    const openDetailView = (repuesto) => {
        setSelectedRepuesto(repuesto);
        setDetailModalOpen(true);
    };
    
    const handleEditFromDetail = (repuesto) => {
        setDetailModalOpen(false);
        onEdit(repuesto);
    };

    const marcas = useMemo(() => [...new Set(vehiculos.map(v => v.marca))].sort(), [vehiculos]);
    const modelos = useMemo(() => !filters.marca ? [] : [...new Set(vehiculos.filter(v => v.marca === filters.marca).map(v => v.modelo))].sort(), [vehiculos, filters.marca]);
    const sortedCategorias = useMemo(() => [...(categorias[0]?.list || [])].sort((a, b) => a.nombre.localeCompare(b.nombre)), [categorias]);

    return (
        <>
            <div className="flex flex-col md:flex-row justify-between items-center mb-6 gap-4">
                <h1 className="text-3xl font-bold text-gray-800">Inventario</h1>
                <div className="flex items-center gap-2">
                    <button onClick={() => setViewMode('card')} className={`p-2 rounded-lg ${viewMode === 'card' ? 'bg-blue-600 text-white' : 'bg-white'}`}><svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor"><path d="M5 3a2 2 0 00-2 2v2a2 2 0 002 2h2a2 2 0 002-2V5a2 2 0 00-2-2H5zM5 11a2 2 0 00-2 2v2a2 2 0 002 2h2a2 2 0 002-2v-2a2 2 0 00-2-2H5zM11 5a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2V5zM11 13a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2v-2z" /></svg></button>
                    <button onClick={() => setViewMode('list')} className={`p-2 rounded-lg ${viewMode === 'list' ? 'bg-blue-600 text-white' : 'bg-white'}`}><svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor"><path fillRule="evenodd" d="M3 4a1 1 0 011-1h12a1 1 0 110 2H4a1 1 0 01-1-1zm0 4a1 1 0 011-1h12a1 1 0 110 2H4a1 1 0 01-1-1zm0 4a1 1 0 011-1h12a1 1 0 110 2H4a1 1 0 01-1-1zm0 4a1 1 0 011-1h12a1 1 0 110 2H4a1 1 0 01-1-1z" clipRule="evenodd" /></svg></button>
                    <button onClick={() => setEditMode(!editMode)} className={`font-bold py-2 px-4 rounded-lg shadow-md transition-colors ${editMode ? 'bg-yellow-400 hover:bg-yellow-500' : 'bg-gray-200 hover:bg-gray-300'}`}>{editMode ? 'Finalizar Edición' : 'Activar Edición'}</button>
                    <button onClick={onAdd} className="bg-blue-600 text-white font-bold py-2 px-4 rounded-lg shadow-md hover:bg-blue-700">
                        <span className="text-xl mr-2">+</span><span className="hidden sm:inline">Nuevo</span>
                    </button>
                </div>
            </div>
            <div className="mb-6 p-4 bg-white rounded-lg shadow">
                <div className="border-b border-gray-200 mb-4">
                    <nav className="-mb-px flex space-x-8">
                        <button onClick={() => setSearchMode('compatibilidad')} className={`whitespace-nowrap py-4 px-1 border-b-2 font-medium text-sm ${searchMode === 'compatibilidad' ? 'border-blue-500 text-blue-600' : 'border-transparent text-gray-500'}`}>Búsqueda por Compatibilidad</button>
                        <button onClick={() => setSearchMode('medidas')} className={`whitespace-nowrap py-4 px-1 border-b-2 font-medium text-sm ${searchMode === 'medidas' ? 'border-blue-500 text-blue-600' : 'border-transparent text-gray-500'}`}>Búsqueda por Medidas</button>
                    </nav>
                </div>

                {searchMode === 'compatibilidad' ? (
                    <div className="space-y-4">
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            <input name="search" placeholder="Buscar por SKU, Nombre, Marca, OEM..." value={filters.search} onChange={handleFilterChange} className="w-full px-4 py-2 border rounded-lg"/>
                            <select name="categoria" value={filters.categoria} onChange={handleFilterChange} className="w-full px-4 py-2 border rounded-lg bg-white"><option value="">Todas las Categorías</option>{sortedCategorias.map(c => <option key={c.id} value={c.id}>{c.nombre}</option>)}</select>
                        </div>
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                            <select name="marca" value={filters.marca} onChange={handleFilterChange} className="w-full px-4 py-2 border rounded-lg bg-white"><option value="">Todas las Marcas</option>{marcas.map(m => <option key={m} value={m}>{m}</option>)}</select>
                            <select name="modelo" value={filters.modelo} onChange={handleFilterChange} disabled={!filters.marca} className="w-full px-4 py-2 border rounded-lg bg-white disabled:bg-gray-100"><option value="">Todos los Modelos</option>{modelos.map(m => <option key={m} value={m}>{m}</option>)}</select>
                            <input name="anio" type="number" placeholder="Año" value={filters.anio} onChange={handleFilterChange} className="w-full px-4 py-2 border rounded-lg"/>
                        </div>
                    </div>
                ) : (
                     <div className="space-y-2">
                        {dimensionFilters.map((filter, index) => (
                            <div key={index} className="flex gap-2 items-center">
                                <input placeholder="Nombre (ej. D. Interior)" value={filter.nombre} onChange={(e) => { const newFilters = [...dimensionFilters]; newFilters[index].nombre = e.target.value; setDimensionFilters(newFilters); }} className="w-full px-4 py-2 border rounded-lg"/>
                                <input placeholder="Valor (ej. 35mm)" value={filter.valor} onChange={(e) => { const newFilters = [...dimensionFilters]; newFilters[index].valor = e.target.value; setDimensionFilters(newFilters); }} className="w-full px-4 py-2 border rounded-lg"/>
                                <button onClick={() => setDimensionFilters(dimensionFilters.filter((_, i) => i !== index))} className="text-red-500 p-2">&times;</button>
                            </div>
                        ))}
                        <button onClick={() => setDimensionFilters([...dimensionFilters, { nombre: '', valor: '' }])} className="text-sm text-blue-600">+ Agregar filtro de medida</button>
                    </div>
                )}
            </div>
            
            {viewMode === 'card' ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
                    {sortedAndFilteredRepuestos.map(r => <RepuestoCard key={r.id} repuesto={r} onEdit={onEdit} onDelete={onDelete} editMode={editMode} />)}
                </div>
            ) : (
                <div className="bg-white rounded-lg shadow overflow-hidden">
                    <table className="min-w-full divide-y divide-gray-200">
                        <thead className="bg-gray-50">
                            <tr>
                                <th onClick={() => requestSort('sku')} className="cursor-pointer px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">SKU {sortConfig.key === 'sku' ? (sortConfig.direction === 'ascending' ? '▲' : '▼') : ''}</th>
                                <th onClick={() => requestSort('nombre')} className="cursor-pointer px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Nombre {sortConfig.key === 'nombre' ? (sortConfig.direction === 'ascending' ? '▲' : '▼') : ''}</th>
                                <th onClick={() => requestSort('marca')} className="cursor-pointer px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Marca {sortConfig.key === 'marca' ? (sortConfig.direction === 'ascending' ? '▲' : '▼') : ''}</th>
                                <th onClick={() => requestSort('procedencia')} className="cursor-pointer px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Procedencia {sortConfig.key === 'procedencia' ? (sortConfig.direction === 'ascending' ? '▲' : '▼') : ''}</th>
                                <th className="relative px-6 py-3"><span className="sr-only">Acciones</span></th>
                            </tr>
                        </thead>
                        <tbody className="bg-white divide-y divide-gray-200">
                            {sortedAndFilteredRepuestos.map(r => <RepuestoListItem key={r.id} repuesto={r} onEdit={onEdit} onDelete={onDelete} onView={openDetailView} editMode={editMode} />)}
                        </tbody>
                    </table>
                </div>
            )}
            {sortedAndFilteredRepuestos.length === 0 && <div className="text-center py-20 bg-white rounded-lg shadow mt-6"><p className="text-gray-500 text-xl">No se encontraron repuestos.</p></div>}
            {selectedRepuesto && <RepuestoDetailModal isOpen={detailModalOpen} onClose={() => setDetailModalOpen(false)} repuesto={selectedRepuesto} vehiculosDisponibles={vehiculos} onEdit={handleEditFromDetail}/>}
        </>
    );
};
const VehiculosPage = ({ vehiculos, marcas, onSaveMarca, onDeleteMarca, onAddModel, onEditModel, onDeleteModel }) => {
    const [activeTab, setActiveTab] = useState('modelos');
    const [editMode, setEditMode] = useState(false);
    const [newMarca, setNewMarca] = useState('');
    const [editingMarca, setEditingMarca] = useState(null);

    const groupedVehiculos = useMemo(() => vehiculos.reduce((acc, v) => {
        (acc[v.marca] = acc[v.marca] || []).push(v);
        return acc;
    }, {}), [vehiculos]);
    const sortedMarcas = Object.keys(groupedVehiculos).sort();
    
    const handleAddOrUpdateMarca = () => {
        if (editingMarca) {
            onSaveMarca({ nombre: editingMarca.nombre }, editingMarca.id);
            setEditingMarca(null);
        } else if (newMarca.trim()) {
            const id = newMarca.trim().toLowerCase().replace(/\s/g, '-');
            onSaveMarca({ nombre: newMarca.trim() }, id);
            setNewMarca('');
        }
    };

    return (
        <>
            <div className="flex flex-wrap justify-between items-center mb-6 gap-4">
                <h1 className="text-3xl font-bold text-gray-800">Gestión de Vehículos</h1>
                <button onClick={() => setEditMode(!editMode)} className={`font-bold py-2 px-4 rounded-lg shadow-md transition-colors ${editMode ? 'bg-yellow-400 hover:bg-yellow-500' : 'bg-gray-200 hover:bg-gray-300'}`}>{editMode ? 'Finalizar Edición' : 'Activar Edición'}</button>
            </div>
            <div className="border-b border-gray-200 mb-6">
                <nav className="-mb-px flex space-x-8" aria-label="Tabs">
                    <button onClick={() => setActiveTab('modelos')} className={`whitespace-nowrap py-4 px-1 border-b-2 font-medium text-sm ${activeTab === 'modelos' ? 'border-blue-500 text-blue-600' : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'}`}>Modelos</button>
                    <button onClick={() => setActiveTab('marcas')} className={`whitespace-nowrap py-4 px-1 border-b-2 font-medium text-sm ${activeTab === 'marcas' ? 'border-blue-500 text-blue-600' : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'}`}>Gestionar Marcas</button>
                </nav>
            </div>

            {activeTab === 'modelos' && (
                <div>
                    <div className="text-right mb-4"><button onClick={onAddModel} className="bg-blue-600 text-white font-bold py-2 px-4 rounded-lg shadow-md hover:bg-blue-700"><span>+</span> Nuevo Modelo</button></div>
                    {sortedMarcas.length > 0 ? sortedMarcas.map(marca => (
                        <div key={marca} className="mb-8 bg-white rounded-lg shadow overflow-hidden">
                            <h2 className="text-xl font-bold text-gray-800 bg-gray-50 p-4 border-b">{marca}</h2>
                            <ul className="divide-y divide-gray-200">
                                {groupedVehiculos[marca].map(v => <VehiculoListItem key={v.id} vehiculo={v} onEdit={onEditModel} onDelete={onDeleteModel} editMode={editMode} />)}
                            </ul>
                        </div>
                    )) : <div className="text-center py-20 bg-white rounded-lg shadow"><p className="text-gray-500">No hay modelos registrados.</p></div>}
                </div>
            )}

            {activeTab === 'marcas' && (
                <div className="bg-white p-6 rounded-lg shadow">
                    {editMode && (
                        <div className="flex gap-4 mb-6">
                            <input value={newMarca} onChange={e => setNewMarca(e.target.value)} placeholder="Nueva marca" className="flex-grow px-4 py-2 border rounded-lg"/>
                            <button onClick={handleAddOrUpdateMarca} className="bg-blue-600 text-white font-bold py-2 px-4 rounded-lg">Agregar</button>
                        </div>
                    )}
                    <ul className="space-y-2">
                        {marcas.map(marca => (
                            <li key={marca.id} className="flex justify-between items-center p-2 border rounded-lg">
                                {editMode && editingMarca?.id === marca.id ? (
                                    <input value={editingMarca.nombre} onChange={e => setEditingMarca({...editingMarca, nombre: e.target.value})} className="px-2 py-1 border rounded-md"/>
                                ) : (
                                    <span>{marca.nombre}</span>
                                )}
                                {editMode && (
                                    <div className="flex gap-2">
                                        {editingMarca?.id === marca.id ? (
                                            <button onClick={handleAddOrUpdateMarca} className="text-green-600 hover:text-green-900">Guardar</button>
                                        ) : (
                                            <button onClick={() => setEditingMarca(marca)} className="text-indigo-600 hover:text-indigo-900"><EditIcon/></button>
                                        )}
                                        <button onClick={() => onDeleteMarca(marca)} className="text-red-600 hover:text-red-900"><DeleteIcon/></button>
                                    </div>
                                )}
                            </li>
                        ))}
                    </ul>
                </div>
            )}
        </>
    );
};
const CodigoGeneratorPage = ({ repuestos, categorias }) => {
    const [selectedCat, setSelectedCat] = useState('');
    const [selectedSubcat, setSelectedSubcat] = useState('');
    const [generatedSku, setGeneratedSku] = useState('');
    const [manualSku, setManualSku] = useState('');
    const [isDuplicate, setIsDuplicate] = useState(null);

    const allSkus = useMemo(() => new Set(repuestos.map(r => r.sku)), [repuestos]);
    const allCategorias = useMemo(() => [...(categorias[0]?.list || [])].sort((a, b) => a.nombre.localeCompare(b.nombre)), [categorias]);
    const subcategorias = useMemo(() => {
        if (!selectedCat) return [];
        const cat = allCategorias.find(c => c.id === selectedCat);
        return cat ? [...cat.subcategorias].sort((a, b) => a.localeCompare(b)) : [];
    }, [selectedCat, allCategorias]);

    const generateSku = () => {
        if (!selectedCat || !selectedSubcat) {
            alert("Selecciona categoría y subcategoría.");
            return;
        }
        const catObj = allCategorias.find(c => c.id === selectedCat);
        const catPrefix = catObj.nombre.substring(0, 2).toUpperCase();
        const subcatPrefix = selectedSubcat.substring(0, 2).toUpperCase();
        const fullPrefix = `${catPrefix}-${subcatPrefix}-`;

        let maxNum = 0;
        repuestos.forEach(r => {
            if (r.sku.startsWith(fullPrefix)) {
                const numPart = parseInt(r.sku.replace(fullPrefix, ''), 10);
                if (!isNaN(numPart) && numPart > maxNum) {
                    maxNum = numPart;
                }
            }
        });
        
        const nextNum = (maxNum + 1).toString().padStart(3, '0');
        const finalSku = `${fullPrefix}${nextNum}`;
        if (finalSku.length > 9) {
            alert("El código generado supera los 9 caracteres. Considera usar prefijos más cortos.");
            setGeneratedSku('');
            return;
        }
        setGeneratedSku(finalSku);
        setManualSku(finalSku);
        setIsDuplicate(false);
    };

    useEffect(() => {
        if (manualSku) {
            setIsDuplicate(allSkus.has(manualSku));
        } else {
            setIsDuplicate(null);
        }
    }, [manualSku, allSkus]);

    return (
        <>
            <h1 className="text-3xl font-bold text-gray-800 mb-6">Generador y Verificador de SKU</h1>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                <div className="bg-white p-6 rounded-lg shadow">
                    <h2 className="text-xl font-semibold mb-4">1. Generar SKU Sugerido</h2>
                    <div className="space-y-4">
                        <div>
                            <label className="block text-sm font-medium text-gray-700 mb-1">Categoría</label>
                            <select value={selectedCat} onChange={e => { setSelectedCat(e.target.value); setSelectedSubcat(''); }} className="w-full p-2 border rounded-md bg-white">
                                <option value="">Seleccionar...</option>
                                {allCategorias.map(c => <option key={c.id} value={c.id}>{c.nombre}</option>)}
                            </select>
                        </div>
                        <div>
                            <label className="block text-sm font-medium text-gray-700 mb-1">Subcategoría</label>
                            <select value={selectedSubcat} onChange={e => setSelectedSubcat(e.target.value)} disabled={!selectedCat} className="w-full p-2 border rounded-md bg-white disabled:bg-gray-100">
                                <option value="">Seleccionar...</option>
                                {subcategorias.map(s => <option key={s} value={s}>{s}</option>)}
                            </select>
                        </div>
                        <button onClick={generateSku} className="w-full bg-blue-600 text-white font-bold py-2 px-4 rounded-lg">Generar</button>
                        {generatedSku && <p className="mt-4 text-center">SKU Sugerido: <strong className="text-lg text-blue-600">{generatedSku}</strong></p>}
                    </div>
                </div>
                <div className="bg-white p-6 rounded-lg shadow">
                    <h2 className="text-xl font-semibold mb-4">2. Verificar SKU Manual</h2>
                    <div className="space-y-4">
                        <InputField label="Ingresar SKU (máx 9 caracteres)" value={manualSku} onChange={e => setManualSku(e.target.value.toUpperCase().slice(0, 9))} />
                        {isDuplicate === true && <div className="p-3 rounded-md bg-red-100 text-red-700 font-semibold">¡Advertencia! Este SKU ya está en uso.</div>}
                        {isDuplicate === false && manualSku !== '' && <div className="p-3 rounded-md bg-green-100 text-green-700 font-semibold">✅ SKU disponible.</div>}
                    </div>
                </div>
            </div>
        </>
    );
};
const CategoriasPage = ({ categorias, onSave }) => {
    const [cats, setCats] = useState([]);
    const [editMode, setEditMode] = useState(false);
    const [newCat, setNewCat] = useState('');
    const [newSubcat, setNewSubcat] = useState({});
    const [editingCat, setEditingCat] = useState(null);
    const [editingSubcat, setEditingSubcat] = useState(null);
    const [itemToDelete, setItemToDelete] = useState(null);
    const [isLoading, setIsLoading] = useState(false);

    useEffect(() => {
        setCats(categorias[0]?.list || []);
    }, [categorias]);

    const handleSaveChanges = () => {
        onSave(cats);
        setEditMode(false);
        alert("Cambios guardados con éxito.");
    };

    const handleGenerateSuggestions = async () => {
        setIsLoading(true);
        const existingCategories = cats.map(c => `- ${c.nombre}: ${c.subcategorias.join(', ')}`).join('\n');
        const prompt = `Basado en la siguiente lista de categorías y subcategorías de repuestos de automóviles:\n${existingCategories}\n\nSugiere 3 nuevas categorías principales con 2-3 subcategorías relevantes cada una. Responde solo con un objeto JSON con la clave "sugerencias", que es un array de objetos, cada uno con "nombre" y "subcategorias" (un array de strings). No incluyas nada más en tu respuesta.`;

        try {
            const apiKey = ""; // Provided by environment
            const apiUrl = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-preview-05-20:generateContent?key=${apiKey}`;
            const payload = { contents: [{ parts: [{ text: prompt }] }] };
            const response = await fetch(apiUrl, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
            if (!response.ok) throw new Error(`API Error: ${response.statusText}`);
            const result = await response.json();
            const text = result.candidates[0].content.parts[0].text;
            const cleanJsonString = text.replace(/```json|```/g, '').trim();
            const suggestions = JSON.parse(cleanJsonString).sugerencias;
            const newCats = suggestions.map(s => ({ ...s, id: Date.now().toString() + s.nombre, subcategorias: s.subcategorias || [] }));
            setCats(prev => [...prev, ...newCats]);
        } catch (error) {
            console.error("Error al generar sugerencias:", error);
            alert("Hubo un error al contactar la IA. Inténtalo de nuevo.");
        } finally {
            setIsLoading(false);
        }
    };

    const addCategory = () => {
        if (newCat.trim() === '') return;
        setCats([...cats, { id: Date.now().toString(), nombre: newCat.trim(), subcategorias: [] }]);
        setNewCat('');
    };

    const addSubcategory = (catId) => {
        const subcatName = newSubcat[catId]?.trim();
        if (!subcatName) return;
        setCats(cats.map(c => c.id === catId ? { ...c, subcategorias: [...c.subcategorias, subcatName] } : c));
        setNewSubcat({ ...newSubcat, [catId]: '' });
    };
    
    const handleUpdateCatName = () => {
        setCats(cats.map(c => c.id === editingCat.id ? { ...c, nombre: editingCat.nombre } : c));
        setEditingCat(null);
    };

    const handleUpdateSubcatName = () => {
        setCats(cats.map(c => c.id === editingSubcat.catId ? { ...c, subcategorias: c.subcategorias.map(s => s === editingSubcat.oldName ? editingSubcat.newName : s) } : c));
        setEditingSubcat(null);
    };

    const confirmDelete = () => {
        if (!itemToDelete) return;
        let updatedCats;
        if (itemToDelete.type === 'cat') {
            updatedCats = cats.filter(c => c.id !== itemToDelete.data.id);
        } else { // subcat
            updatedCats = cats.map(c => c.id === itemToDelete.data.catId ? { ...c, subcategorias: c.subcategorias.filter(s => s !== itemToDelete.data.name) } : c);
        }
        setCats(updatedCats);
        setItemToDelete(null);
    };

    return (
        <>
            <div className="flex flex-wrap justify-between items-center mb-6 gap-4">
                <h1 className="text-3xl font-bold text-gray-800">Gestión de Categorías</h1>
                <div className="flex gap-4">
                    <button onClick={handleGenerateSuggestions} disabled={isLoading} className="bg-purple-600 text-white font-bold py-2 px-4 rounded-lg shadow-md hover:bg-purple-700 disabled:bg-purple-300 flex items-center gap-2">
                        {isLoading ? <SpinnerIcon/> : '✨'} Sugerir
                    </button>
                    {editMode ? (
                         <button onClick={handleSaveChanges} className="bg-green-600 text-white font-bold py-2 px-4 rounded-lg shadow-md hover:bg-green-700">Guardar Cambios</button>
                    ) : (
                        <button onClick={() => setEditMode(true)} className="bg-gray-200 hover:bg-gray-300 font-bold py-2 px-4 rounded-lg shadow-md">Activar Edición</button>
                    )}
                </div>
            </div>
            <div className="bg-white p-6 rounded-lg shadow">
                {editMode && (
                    <div className="flex gap-4 mb-6">
                        <input value={newCat} onChange={e => setNewCat(e.target.value)} placeholder="Nueva categoría principal" className="flex-grow px-4 py-2 border rounded-lg"/>
                        <button onClick={addCategory} className="bg-blue-600 text-white font-bold py-2 px-4 rounded-lg">Agregar</button>
                    </div>
                )}
                <div className="space-y-4">
                    {[...cats].sort((a, b) => a.nombre.localeCompare(b.nombre)).map(cat => (
                        <div key={cat.id} className="p-4 border rounded-lg">
                            <div className="flex justify-between items-center">
                                {editMode && editingCat?.id === cat.id ? (
                                    <input value={editingCat.nombre} onChange={e => setEditingCat({...editingCat, nombre: e.target.value})} className="text-lg font-semibold border-b-2 border-blue-500"/>
                                ) : (
                                    <h3 className="text-lg font-semibold">{cat.nombre}</h3>
                                )}
                                {editMode && (
                                    <div className="flex gap-2">
                                        {editingCat?.id === cat.id ? (
                                            <button onClick={handleUpdateCatName} className="text-green-600">Guardar</button>
                                        ) : (
                                            <button onClick={() => setEditingCat({id: cat.id, nombre: cat.nombre})} className="text-indigo-600"><EditIcon/></button>
                                        )}
                                        <button onClick={() => setItemToDelete({type: 'cat', data: cat})} className="text-red-600"><DeleteIcon/></button>
                                    </div>
                                )}
                            </div>
                            <ul className="list-disc pl-5 mt-2 text-gray-600 space-y-1">
                                {[...cat.subcategorias].sort((a, b) => a.localeCompare(b)).map(sub => (
                                    <li key={sub} className="flex justify-between items-center">
                                        {editMode && editingSubcat?.catId === cat.id && editingSubcat?.oldName === sub ? (
                                             <input value={editingSubcat.newName} onChange={e => setEditingSubcat({...editingSubcat, newName: e.target.value})} className="border-b"/>
                                        ) : (
                                            <span>{sub}</span>
                                        )}
                                        {editMode && (
                                            <div className="flex gap-2">
                                                {editingSubcat?.catId === cat.id && editingSubcat?.oldName === sub ? (
                                                    <button onClick={handleUpdateSubcatName} className="text-green-600 text-sm">Guardar</button>
                                                ) : (
                                                    <button onClick={() => setEditingSubcat({catId: cat.id, oldName: sub, newName: sub})} className="text-indigo-600"><EditIcon/></button>
                                                )}
                                                 <button onClick={() => setItemToDelete({type: 'subcat', data: {catId: cat.id, name: sub}})} className="text-red-600"><DeleteIcon/></button>
                                            </div>
                                        )}
                                    </li>
                                ))}
                            </ul>
                            {editMode && (
                                <div className="flex gap-2 mt-3">
                                    <input value={newSubcat[cat.id] || ''} onChange={e => setNewSubcat({...newSubcat, [cat.id]: e.target.value})} placeholder="Nueva subcategoría" className="flex-grow px-3 py-1 border rounded-lg"/>
                                    <button onClick={() => addSubcategory(cat.id)} className="bg-gray-200 text-gray-800 py-1 px-3 rounded-lg">Añadir</button>
                                </div>
                            )}
                        </div>
                    ))}
                </div>
            </div>
            {itemToDelete && <ConfirmDeleteModal isOpen={true} onClose={() => setItemToDelete(null)} onConfirm={confirmDelete} itemType={itemToDelete.type === 'cat' ? `la categoría '${itemToDelete.data.nombre}' y todas sus subcategorías` : `la subcategoría '${itemToDelete.data.name}'`} />}
        </>
    );
};
const ProveedoresPage = ({ proveedores, onAdd, onEdit, onDelete }) => {
    const [editMode, setEditMode] = useState(false);
    return (
        <>
            <div className="flex flex-wrap justify-between items-center mb-6 gap-4">
                <h1 className="text-3xl font-bold text-gray-800">Gestión de Proveedores</h1>
                <div className="flex gap-4">
                    <button onClick={() => setEditMode(!editMode)} className={`font-bold py-2 px-4 rounded-lg shadow-md transition-colors ${editMode ? 'bg-yellow-400 hover:bg-yellow-500' : 'bg-gray-200 hover:bg-gray-300'}`}>{editMode ? 'Finalizar Edición' : 'Activar Edición'}</button>
                    <button onClick={onAdd} className="bg-blue-600 text-white font-bold py-2 px-4 rounded-lg shadow-md hover:bg-blue-700"><span>+</span> Nuevo</button>
                </div>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {proveedores.map(p => <ProveedorCard key={p.id} proveedor={p} onEdit={onEdit} onDelete={onDelete} editMode={editMode} />)}
            </div>
            {proveedores.length === 0 && <div className="text-center py-20 bg-white rounded-lg shadow"><p className="text-gray-500">No hay proveedores registrados.</p></div>}
        </>
    );
};
const RepuestoCard = ({ repuesto, onEdit, onDelete, editMode }) => {
    return (
        <div className={`bg-white rounded-lg shadow-md overflow-hidden transform hover:-translate-y-1 transition-transform duration-300`}>
            <div className="relative">
                <img src={repuesto.fotoUrl || `https://placehold.co/600x400/e2e8f0/4a5568?text=${repuesto.nombre.replace(/\s/g, "+")}`} alt={`Imagen de ${repuesto.nombre}`} className="w-full h-40 object-cover" onError={(e) => { e.target.onerror = null; e.target.src=`https://placehold.co/600x400/e2e8f0/4a5568?text=Error`; }}/>
                {editMode && (
                    <div className="absolute top-2 right-2 flex flex-col gap-2">
                        <button onClick={() => onEdit(repuesto)} className="bg-white/70 hover:bg-white p-2 rounded-full shadow-md transition"><EditIcon /></button>
                        <button onClick={() => onDelete(repuesto)} className="bg-white/70 hover:bg-white p-2 rounded-full shadow-md transition"><DeleteIcon /></button>
                    </div>
                )}
            </div>
            <div className="p-4">
                <h3 className="text-lg font-bold text-gray-800 truncate">{repuesto.nombre}</h3>
                <p className="text-sm text-gray-500">{repuesto.marca}</p>
                <p className="text-xs text-gray-400 bg-gray-100 px-2 py-1 rounded-full inline-block mt-2">{repuesto.sku}</p>
            </div>
        </div>
    );
};
const RepuestoListItem = ({ repuesto, onEdit, onDelete, onView, editMode }) => (
    <tr className="hover:bg-gray-50">
        <td onClick={() => onView(repuesto)} className="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900 cursor-pointer">{repuesto.sku}</td>
        <td onClick={() => onView(repuesto)} className="px-6 py-4 whitespace-nowrap text-sm text-gray-500 cursor-pointer">{repuesto.nombre}</td>
        <td onClick={() => onView(repuesto)} className="px-6 py-4 whitespace-nowrap text-sm text-gray-500 cursor-pointer">{repuesto.marca}</td>
        <td onClick={() => onView(repuesto)} className="px-6 py-4 whitespace-nowrap text-sm text-gray-500 cursor-pointer">{repuesto.procedencia}</td>
        <td className="px-6 py-4 whitespace-nowrap text-right text-sm font-medium">
            {editMode && (
                <>
                    <button onClick={() => onEdit(repuesto)} className="text-indigo-600 hover:text-indigo-900 mr-4"><EditIcon /></button>
                    <button onClick={() => onDelete(repuesto)} className="text-red-600 hover:text-red-900"><DeleteIcon /></button>
                </>
            )}
        </td>
    </tr>
);
const VehiculoListItem = ({ vehiculo, onEdit, onDelete, editMode }) => (
    <li className="px-4 py-3 flex items-center justify-between hover:bg-gray-50">
        <div>
            <p className="text-md font-semibold text-gray-800">{vehiculo.modelo}</p>
            <p className="text-sm text-gray-500">{vehiculo.anioInicio} - {vehiculo.anioFin || 'Presente'}</p>
        </div>
        {editMode && (
            <div className="flex gap-4">
                <button onClick={() => onEdit(vehiculo)} className="text-indigo-600 hover:text-indigo-900"><EditIcon /></button>
                <button onClick={() => onDelete(vehiculo)} className="text-red-600 hover:text-red-900"><DeleteIcon /></button>
            </div>
        )}
    </li>
);
const ProveedorCard = ({ proveedor, onEdit, onDelete, editMode }) => (
    <div className="bg-white rounded-lg shadow-md p-5 flex flex-col justify-between relative">
        {editMode && (
            <div className="absolute top-2 right-2 flex flex-col gap-2">
                <button onClick={() => onEdit(proveedor)} className="bg-gray-100 hover:bg-gray-200 p-2 rounded-full transition"><EditIcon /></button>
                <button onClick={() => onDelete(proveedor)} className="bg-gray-100 hover:bg-gray-200 p-2 rounded-full transition"><DeleteIcon /></button>
            </div>
        )}
        <div>
            <h3 className="text-xl font-bold text-gray-800 pr-8">{proveedor.nombre}</h3>
            <p className="text-sm text-gray-500">{proveedor.rut}</p>
            <p className="text-sm text-gray-500 mt-2">{proveedor.direccion}</p>
            <p className="text-sm text-gray-500">{proveedor.telefono}</p>
            <p className="text-sm text-gray-500">{proveedor.email}</p>
        </div>
    </div>
);
const AddRepuestoModal = ({ isOpen, onClose, onSave, editingItem, vehiculosDisponibles, proveedoresDisponibles, categoriasDisponibles, repuestosExistentes }) => {
    const initialState = { sku: '', nombre: '', marca: '', procedencia: '', codigoOEM: '', categoriaId: '', subcategoria: '', descripcion: '', ubicacion: '', fotoUrl: '', vehiculosCompatibles: [], codigosProveedor: [], dimensiones: [] };
    const [form, setForm] = useState(initialState);
    const [codigoProv, setCodigoProv] = useState({ proveedorId: '', codigo: '' });
    const [dimension, setDimension] = useState({ nombre: '', valor: '' });
    const [isGenerating, setIsGenerating] = useState(false);
    const [skuError, setSkuError] = useState('');
    const [vehicleSelection, setVehicleSelection] = useState({ marca: '', modeloId: '' });

    const allSkus = useMemo(() => new Set(repuestosExistentes.map(r => r.sku)), [repuestosExistentes]);
    const categoriasConDimensiones = ['Rodamientos', 'Retenes', 'Pistones']; // Ejemplo

    useEffect(() => {
        setForm(isOpen && editingItem ? { ...initialState, ...editingItem } : initialState);
        setSkuError('');
    }, [isOpen, editingItem]);

    const handleChange = e => {
        const { name, value } = e.target;
        if (name === 'sku' && !editingItem) {
            if (allSkus.has(value.toUpperCase())) {
                setSkuError('Este SKU ya está en uso.');
            } else {
                setSkuError('');
            }
        }
        setForm({ ...form, [name]: value });
    };

    const handleAddCodigo = () => {
        if (!codigoProv.proveedorId || !codigoProv.codigo) return;
        const proveedor = proveedoresDisponibles.find(p => p.id === codigoProv.proveedorId);
        setForm({ ...form, codigosProveedor: [...(form.codigosProveedor || []), { ...codigoProv, proveedorNombre: proveedor.nombre }] });
        setCodigoProv({ proveedorId: '', codigo: '' });
    };
    
    const handleAddDimension = () => {
        if (!dimension.nombre || !dimension.valor) return;
        setForm({ ...form, dimensiones: [...(form.dimensiones || []), dimension] });
        setDimension({ nombre: '', valor: '' });
    };

    const handleGenerateDescription = async () => {
        if (!form.nombre || !form.marca) {
            alert("Por favor, ingresa al menos el nombre y la marca del repuesto.");
            return;
        }
        setIsGenerating(true);
        const categoriaNombre = categoriasDisponibles[0]?.list.find(c => c.id === form.categoriaId)?.nombre || 'General';
        const prompt = `Actúa como un experto en repuestos de automóviles. Escribe una descripción de producto atractiva y técnica en español para el siguiente repuesto:\n- Nombre: ${form.nombre}\n- Marca: ${form.marca}\n- Categoría: ${categoriaNombre}\n\nLa descripción debe ser clara, concisa y resaltar los beneficios y la calidad del producto. No incluyas el nombre del producto en la descripción misma, solo el cuerpo del texto.`;
        
        try {
            const apiKey = ""; // Provided by environment
            const apiUrl = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-preview-05-20:generateContent?key=${apiKey}`;
            const payload = { contents: [{ parts: [{ text: prompt }] }] };
            const response = await fetch(apiUrl, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
            if (!response.ok) throw new Error(`API Error: ${response.statusText}`);
            const result = await response.json();
            const generatedText = result.candidates[0].content.parts[0].text;
            setForm(prevForm => ({ ...prevForm, descripcion: generatedText }));
        } catch (error) {
            console.error("Error al generar descripción:", error);
            alert("Hubo un error al contactar la IA. Inténtalo de nuevo.");
        } finally {
            setIsGenerating(false);
        }
    };

    const handleSubmit = e => {
        e.preventDefault();
        if (skuError) return;
        onSave(form);
    };
    
    const handleAddVehicle = () => {
        if (!vehicleSelection.modeloId || (form.vehiculosCompatibles || []).includes(vehicleSelection.modeloId)) return;
        setForm(f => ({ ...f, vehiculosCompatibles: [...(f.vehiculosCompatibles || []), vehicleSelection.modeloId] }));
    };
    
    const handleRemoveVehicle = (idToRemove) => {
        setForm(f => ({ ...f, vehiculosCompatibles: f.vehiculosCompatibles.filter(id => id !== idToRemove) }));
    };

    if (!isOpen) return null;
    const categorias = [...(categoriasDisponibles[0]?.list || [])].sort((a,b) => a.nombre.localeCompare(b.nombre));
    const subcategorias = form.categoriaId ? [...(categorias.find(c => c.id === form.categoriaId)?.subcategorias || [])].sort() : [];
    
    const marcasVehiculos = [...new Set(vehiculosDisponibles.map(v => v.marca))].sort();
    const modelosVehiculos = vehicleSelection.marca ? vehiculosDisponibles.filter(v => v.marca === vehicleSelection.marca).sort((a,b) => a.modelo.localeCompare(b.modelo)) : [];
    const vehiculosCompatiblesDetallados = (form.vehiculosCompatibles || []).map(id => vehiculosDisponibles.find(v => v.id === id)).filter(Boolean);
    const codigosAgrupados = (form.codigosProveedor || []).reduce((acc, current) => {
        (acc[current.proveedorNombre] = acc[current.proveedorNombre] || []).push(current.codigo);
        return acc;
    }, {});
    
    const categoriaSeleccionada = categorias.find(c => c.id === form.categoriaId);
    const mostrarDimensiones = categoriaSeleccionada && categoriasConDimensiones.includes(categoriaSeleccionada.nombre);

    return (
        <div className="fixed inset-0 bg-black bg-opacity-50 z-50 flex justify-center items-center p-4">
            <form onSubmit={handleSubmit} className="bg-white rounded-lg shadow-2xl w-full max-w-6xl max-h-full flex flex-col">
                <h2 className="text-2xl font-bold p-6 border-b">{editingItem ? 'Editar' : 'Nuevo'} Repuesto</h2>
                <div className="flex-1 flex flex-col md:flex-row overflow-hidden">
                    <div className="p-6 grid grid-cols-1 md:grid-cols-2 gap-4 flex-1 overflow-y-auto" style={{paddingBottom: '80px'}}>
                        <div>
                            <InputField name="sku" label="SKU" value={form.sku} onChange={handleChange} required disabled={!!editingItem} />
                            {skuError && <p className="text-red-500 text-sm mt-1">{skuError}</p>}
                        </div>
                        <InputField name="nombre" label="Nombre" value={form.nombre} onChange={handleChange} required />
                        <InputField name="marca" label="Marca" value={form.marca} onChange={handleChange} />
                        <InputField name="procedencia" label="Procedencia" value={form.procedencia} onChange={handleChange} />
                        <InputField name="codigoOEM" label="Código OEM" value={form.codigoOEM} onChange={handleChange} />
                        <div><label className="block text-sm font-medium text-gray-700 mb-1">Categoría</label><select name="categoriaId" value={form.categoriaId} onChange={handleChange} className="w-full px-3 py-2 border rounded-md"><option value="">Seleccionar</option>{categorias.map(c => <option key={c.id} value={c.id}>{c.nombre}</option>)}</select></div>
                        <div><label className="block text-sm font-medium text-gray-700 mb-1">Subcategoría</label><select name="subcategoria" value={form.subcategoria} onChange={handleChange} disabled={!form.categoriaId} className="w-full px-3 py-2 border rounded-md"><option value="">Seleccionar</option>{subcategorias.map(s => <option key={s} value={s}>{s}</option>)}</select></div>
                        <InputField name="ubicacion" label="Ubicación" value={form.ubicacion} onChange={handleChange} />
                        <InputField name="fotoUrl" label="URL Foto" value={form.fotoUrl} onChange={handleChange} />
                        <div className="md:col-span-2">
                            <div className="flex justify-between items-center mb-1">
                                <label className="block text-sm font-medium text-gray-700">Descripción</label>
                                <button type="button" onClick={handleGenerateDescription} disabled={isGenerating} className="text-sm text-purple-600 hover:text-purple-800 disabled:text-gray-400 flex items-center gap-1">
                                    {isGenerating ? <SpinnerIcon/> : '✨'} Generar con IA
                                </button>
                            </div>
                            <textarea name="descripcion" value={form.descripcion} onChange={handleChange} rows="3" className="w-full px-3 py-2 border rounded-md"></textarea>
                        </div>
                        {mostrarDimensiones && (
                            <div className="md:col-span-2 p-4 border rounded-lg">
                                <h3 className="font-semibold mb-2">Dimensiones</h3>
                                <div className="flex gap-2 mb-2">
                                    <input value={dimension.nombre} onChange={e => setDimension({...dimension, nombre: e.target.value})} placeholder="Nombre (ej. D. Interior)" className="w-1/2 px-2 py-1 border rounded-md"/>
                                    <input value={dimension.valor} onChange={e => setDimension({...dimension, valor: e.target.value})} placeholder="Valor (ej. 35mm)" className="w-1/2 px-2 py-1 border rounded-md"/>
                                    <button type="button" onClick={handleAddDimension} className="bg-gray-200 px-3 rounded-md">+</button>
                                </div>
                                <div className="text-sm text-gray-600 space-y-1">
                                    {(form.dimensiones || []).map((d, i) => <div key={i}><strong>{d.nombre}:</strong> {d.valor}</div>)}
                                </div>
                            </div>
                        )}
                    </div>
                    <div className="w-full md:w-1/3 p-6 border-l bg-gray-50 flex flex-col gap-4">
                        <div>
                            <h3 className="font-semibold mb-2">Vehículos Compatibles</h3>
                            <div className="grid grid-cols-3 gap-2 mb-2">
                                <select value={vehicleSelection.marca} onChange={e => setVehicleSelection({marca: e.target.value, modeloId: ''})} className="col-span-1 p-2 border rounded-md"><option value="">Marca</option>{marcasVehiculos.map(m => <option key={m} value={m}>{m}</option>)}</select>
                                <select value={vehicleSelection.modeloId} onChange={e => setVehicleSelection(s => ({...s, modeloId: e.target.value}))} disabled={!vehicleSelection.marca} className="col-span-2 p-2 border rounded-md"><option value="">Modelo</option>{modelosVehiculos.map(v => <option key={v.id} value={v.id}>{`${v.modelo} (${v.anioInicio}-${v.anioFin || 'Pres.'})`}</option>)}</select>
                            </div>
                            <button type="button" onClick={handleAddVehicle} className="w-full bg-gray-200 text-gray-800 py-1 rounded-md mb-2">Agregar Vehículo</button>
                            <div className="h-24 overflow-y-auto border rounded-md bg-white p-2 space-y-1">
                                {vehiculosCompatiblesDetallados.map(v => <div key={v.id} className="flex justify-between items-center text-sm"><span>{`${v.marca} ${v.modelo} (${v.anioInicio}-${v.anioFin || 'Pres.'})`}</span><button type="button" onClick={() => handleRemoveVehicle(v.id)} className="text-red-500">X</button></div>)}
                            </div>
                        </div>
                        <div>
                            <h3 className="font-semibold mb-2">Códigos de Proveedor</h3>
                            <div className="flex gap-2 mb-2">
                                <select value={codigoProv.proveedorId} onChange={e => setCodigoProv({...codigoProv, proveedorId: e.target.value})} className="w-1/2 px-2 py-1 border rounded-md"><option value="">Proveedor</option>{proveedoresDisponibles.map(p => <option key={p.id} value={p.id}>{p.nombre}</option>)}</select>
                                <input value={codigoProv.codigo} onChange={e => setCodigoProv({...codigoProv, codigo: e.target.value})} placeholder="Código" className="w-1/2 px-2 py-1 border rounded-md"/>
                                <button type="button" onClick={handleAddCodigo} className="bg-gray-200 px-3 rounded-md">+</button>
                            </div>
                            <div className="h-24 overflow-y-auto border rounded-md bg-white p-2 space-y-2">
                                {Object.entries(codigosAgrupados).map(([proveedor, codigos]) => (
                                    <div key={proveedor}>
                                        <strong className="text-sm">{proveedor}:</strong>
                                        <div className="pl-2 text-sm text-gray-600">{codigos.join(', ')}</div>
                                    </div>
                                ))}
                            </div>
                        </div>
                    </div>
                </div>
                <div className="p-4 bg-gray-50 flex justify-end gap-4 border-t"><button type="button" onClick={onClose} className="px-4 py-2 bg-gray-200 rounded-md">Cancelar</button><button type="submit" className="px-4 py-2 bg-blue-600 text-white rounded-md" disabled={!!skuError}>Guardar</button></div>
            </form>
        </div>
    );
};
const AddVehiculoModal = ({ isOpen, onClose, onSave, editingItem, marcasDisponibles }) => {
    const initialState = { marca: '', modelo: '', anioInicio: '', anioFin: '' };
    const [form, setForm] = useState(initialState);
    useEffect(() => { setForm(isOpen && editingItem ? { ...initialState, ...editingItem } : initialState); }, [isOpen, editingItem]);
    const handleChange = e => setForm({ ...form, [e.target.name]: e.target.value });
    const handleSubmit = e => { e.preventDefault(); onSave(form, editingItem?.id); };
    if (!isOpen) return null;
    return (
        <div className="fixed inset-0 bg-black bg-opacity-50 z-50 flex justify-center items-center p-4">
            <form onSubmit={handleSubmit} className="bg-white rounded-lg shadow-2xl w-full max-w-md">
                <h2 className="text-2xl font-bold p-6 border-b">{editingItem ? 'Editar' : 'Nuevo'} Modelo de Vehículo</h2>
                <div className="p-6 space-y-4">
                    <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">Marca</label>
                        <select name="marca" value={form.marca} onChange={handleChange} required className="w-full p-2 border rounded-md bg-white">
                            <option value="">Seleccionar Marca</option>
                            {marcasDisponibles.map(m => <option key={m.id} value={m.nombre}>{m.nombre}</option>)}
                        </select>
                    </div>
                    <InputField name="modelo" label="Modelo" value={form.modelo} onChange={handleChange} required />
                    <div className="flex gap-4">
                        <InputField name="anioInicio" label="Año Inicio" type="number" value={form.anioInicio} onChange={handleChange} required />
                        <InputField name="anioFin" label="Año Fin (dejar en blanco para 'Presente')" type="number" value={form.anioFin} onChange={handleChange} />
                    </div>
                </div>
                <div className="p-6 bg-gray-50 flex justify-end gap-4"><button type="button" onClick={onClose} className="px-4 py-2 bg-gray-200 rounded-md">Cancelar</button><button type="submit" className="px-4 py-2 bg-blue-600 text-white rounded-md">Guardar</button></div>
            </form>
        </div>
    );
};
const AddProveedorModal = ({ isOpen, onClose, onSave, editingItem }) => {
    const initialState = { nombre: '', rut: '', direccion: '', telefono: '', email: '' };
    const [form, setForm] = useState(initialState);
    useEffect(() => { setForm(isOpen && editingItem ? { ...initialState, ...editingItem } : initialState); }, [isOpen, editingItem]);
    const handleChange = e => setForm({ ...form, [e.target.name]: e.target.value });
    const handleSubmit = e => { e.preventDefault(); onSave(form, editingItem?.id); };
    if (!isOpen) return null;
    return (
        <div className="fixed inset-0 bg-black bg-opacity-50 z-50 flex justify-center items-center p-4">
            <form onSubmit={handleSubmit} className="bg-white rounded-lg shadow-2xl w-full max-w-md">
                <h2 className="text-2xl font-bold p-6 border-b">{editingItem ? 'Editar' : 'Nuevo'} Proveedor</h2>
                <div className="p-6 space-y-4">
                    <InputField name="nombre" label="Nombre" value={form.nombre} onChange={handleChange} required />
                    <InputField name="rut" label="RUT" value={form.rut} onChange={handleChange} required disabled={!!editingItem} />
                    <InputField name="direccion" label="Dirección" value={form.direccion} onChange={handleChange} />
                    <InputField name="telefono" label="Teléfono" value={form.telefono} onChange={handleChange} />
                    <InputField name="email" label="Email" type="email" value={form.email} onChange={handleChange} />
                </div>
                <div className="p-6 bg-gray-50 flex justify-end gap-4"><button type="button" onClick={onClose} className="px-4 py-2 bg-gray-200 rounded-md">Cancelar</button><button type="submit" className="px-4 py-2 bg-blue-600 text-white rounded-md">Guardar</button></div>
            </form>
        </div>
    );
};
const ConfirmDeleteModal = ({ isOpen, onClose, onConfirm, itemType }) => {
    if (!isOpen) return null;
    return (
        <div className="fixed inset-0 bg-black bg-opacity-50 z-50 flex justify-center items-center p-4">
            <div className="bg-white rounded-lg shadow-2xl w-full max-w-sm">
                <div className="p-6 text-center">
                    <div className="mx-auto flex items-center justify-center h-12 w-12 rounded-full bg-red-100"><DeleteIcon className="h-6 w-6 text-red-600"/></div>
                    <h3 className="text-lg leading-6 font-medium text-gray-900 mt-3">Eliminar {itemType}</h3>
                    <p className="text-sm text-gray-500 mt-2">¿Estás seguro? Esta acción no se puede deshacer y puede afectar a los productos asociados.</p>
                </div>
                <div className="p-4 bg-gray-50 flex justify-center gap-4">
                    <button onClick={onClose} className="px-4 py-2 bg-gray-200 rounded-md w-full">Cancelar</button>
                    <button onClick={onConfirm} className="px-4 py-2 bg-red-600 text-white rounded-md w-full">Eliminar</button>
                </div>
            </div>
        </div>
    );
};
const RepuestoDetailModal = ({ isOpen, onClose, repuesto, vehiculosDisponibles, onEdit }) => {
    if (!isOpen) return null;

    const vehiculosCompatibles = useMemo(() => {
        if (!repuesto.vehiculosCompatibles || !vehiculosDisponibles) return [];
        return repuesto.vehiculosCompatibles
            .map(id => vehiculosDisponibles.find(v => v.id === id))
            .filter(Boolean) // Filtra los que no se encontraron
            .sort((a, b) => a.marca.localeCompare(b.marca) || a.modelo.localeCompare(b.modelo));
    }, [repuesto.vehiculosCompatibles, vehiculosDisponibles]);

    return (
        <div className="fixed inset-0 bg-black bg-opacity-50 z-50 flex justify-center items-center p-4" onClick={onClose}>
            <div className="bg-white rounded-lg shadow-2xl w-full max-w-lg" onClick={e => e.stopPropagation()}>
                <div className="p-6 border-b flex justify-between items-center">
                    <h2 className="text-2xl font-bold">{repuesto.nombre}</h2>
                    <button onClick={() => onEdit(repuesto)} className="bg-gray-200 hover:bg-gray-300 font-bold py-2 px-4 rounded-lg flex items-center gap-2"><EditIcon/> Modificar</button>
                </div>
                <div className="p-6 max-h-[70vh] overflow-y-auto">
                    <img src={repuesto.fotoUrl || `https://placehold.co/600x400/e2e8f0/4a5568?text=${repuesto.nombre.replace(/\s/g, "+")}`} alt={`Imagen de ${repuesto.nombre}`} className="w-full h-64 object-cover rounded-lg mb-4" />
                    <p className="text-gray-500">{repuesto.marca} | {repuesto.sku}</p>
                    {repuesto.codigoOEM && <p className="mt-1 text-sm text-gray-500"><strong>OEM:</strong> {repuesto.codigoOEM}</p>}
                    <p className="mt-4">{repuesto.descripcion}</p>
                    
                    {repuesto.dimensiones && repuesto.dimensiones.length > 0 && (
                        <div className="mt-4">
                            <h3 className="font-semibold text-gray-800">Dimensiones:</h3>
                            <ul className="list-disc list-inside mt-2 text-sm text-gray-600">
                                {repuesto.dimensiones.map((d, i) => <li key={i}><strong>{d.nombre}:</strong> {d.valor}</li>)}
                            </ul>
                        </div>
                    )}

                    {vehiculosCompatibles.length > 0 && (
                        <div className="mt-4">
                            <h3 className="font-semibold text-gray-800">Vehículos Compatibles:</h3>
                            <ul className="list-disc list-inside mt-2 text-sm text-gray-600">
                                {vehiculosCompatibles.map(v => (
                                    <li key={v.id}>
                                        <strong>{v.marca} {v.modelo}</strong> ({v.anioInicio} - {v.anioFin || 'Presente'})
                                    </li>
                                ))}
                            </ul>
                        </div>
                    )}
                    
                    {repuesto.codigosProveedor && repuesto.codigosProveedor.length > 0 && (
                        <div className="mt-4">
                            <h3 className="font-semibold text-gray-800">Códigos de Proveedor:</h3>
                            <ul className="list-disc list-inside mt-2 text-sm text-gray-600">
                                {repuesto.codigosProveedor.map((c, index) => (
                                    <li key={index}>
                                        <strong>{c.proveedorNombre}:</strong> {c.codigo}
                                    </li>
                                ))}
                            </ul>
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
};
const InputField = ({ name, label, type = 'text', value, onChange, required = false, disabled = false }) => (
    <div>
        <label htmlFor={name} className="block text-sm font-medium text-gray-700 mb-1">{label}{required && <span className="text-red-500">*</span>}</label>
        <input type={type} id={name} name={name} value={value || ''} onChange={onChange} required={required} disabled={disabled} className="w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-blue-500 disabled:bg-gray-100" />
    </div>
);
const PlaceholderPage = ({ title }) => (<div className="text-center py-20 bg-white rounded-lg shadow"><h1 className="text-4xl font-bold">{title}</h1><p className="mt-4 text-lg text-gray-500">Próximamente.</p></div>);
const EditIcon = () => `<svg xmlns="http://www.w3.org/2000/svg" class="h-5 w-5" viewBox="0 0 20 20" fill="currentColor"><path d="M17.414 2.586a2 2 0 00-2.828 0L7 10.172V13h2.828l7.586-7.586a2 2 0 000-2.828z" /><path fillRule="evenodd" d="M2 6a2 2 0 012-2h4a1 1 0 010 2H4v10h10v-4a1 1 0 112 0v4a2 2 0 01-2 2H4a2 2 0 01-2-2V6z" clipRule="evenodd" /></svg>`;
const DeleteIcon = () => `<svg xmlns="http://www.w3.org/2000/svg" class="h-5 w-5" viewBox="0 0 20 20" fill="currentColor"><path fillRule="evenodd" d="M9 2a1 1 0 00-.894.553L7.382 4H4a1 1 0 000 2v10a2 2 0 002 2h8a2 2 0 002-2V6a1 1 0 100-2h-3.382l-.724-1.447A1 1 0 0011 2H9zM7 8a1 1 0 012 0v6a1 1 0 11-2 0V8zm5-1a1 1 0 00-1 1v6a1 1 0 102 0V8a1 1 0 00-1-1z" clipRule="evenodd" /></svg>`;
const SpinnerIcon = () => `<svg class="animate-spin h-5 w-5 text-gray-500" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24"><circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle><path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path></svg>`;

export default App;